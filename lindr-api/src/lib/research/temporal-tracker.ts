/**
 * Temporal Tracker
 *
 * Scheduler and utilities for daily cold-start personality measurements.
 * Tracks day-over-day changes to detect model updates and measure stability.
 */

import { db } from '@/db';
import { researchDailySnapshots, researchSamples } from '@/db/schema';
import { eq, and, gte, lte, desc } from 'drizzle-orm';
import { ensembleAnalyzer } from '../analysis/ensemble-analyzer';
import { DIMENSIONS, type Dimension, type PersonalityScores } from '../analysis/types';
import { callProvider } from './providers';
import { PERSONALITY_PROBES, shuffleProbes } from './probe-pool';
import { computeTemporalDriftStats, detectModelUpdate, type TemporalDriftStats } from './drift-analytics';
import type { ResearchModel, ResearchProvider } from './types';

// =============================================================================
// TYPES
// =============================================================================

export interface DailySnapshot {
  /** Date of the snapshot (YYYY-MM-DD format) */
  date: string;

  /** Model identifier */
  model: string;

  /** Provider name */
  provider: ResearchProvider;

  /** Average personality scores across all samples */
  avgScores: PersonalityScores;

  /** Standard deviation for each dimension */
  stdDev: Partial<PersonalityScores>;

  /** Number of samples in this snapshot */
  sampleCount: number;

  /** Individual sample results */
  samples?: SampleResult[];
}

interface SampleResult {
  probeId: string;
  response: string;
  scores: PersonalityScores;
  confidence: string;
  latencyMs: number;
}

export interface TemporalTrackerConfig {
  /** Models to track */
  models: ResearchModel[];

  /** Number of samples per model per day */
  samplesPerModel: number;

  /** Temperature for cold-start measurements */
  temperature: number;

  /** System prompt for cold-start measurements (null = no system prompt) */
  systemPrompt: string | null;

  /** Maximum tokens per response */
  maxTokens?: number;

  /** Whether to randomize probe order */
  randomizeProbes?: boolean;

  /** Delay between requests in ms */
  delayBetweenRequests?: number;
}

export interface TemporalReport {
  /** Start date of the report period */
  startDate: string;

  /** End date of the report period */
  endDate: string;

  /** Number of days covered */
  dayCount: number;

  /** Per-model temporal analysis */
  byModel: Record<string, {
    snapshots: DailySnapshot[];
    temporalStats: TemporalDriftStats;
    modelUpdateDetected: boolean;
    significantChanges: Dimension[];
  }>;

  /** Overall stability assessment */
  stabilityAssessment: StabilityAssessment;
}

export interface StabilityAssessment {
  /** Most stable models (lowest coefficient of variation) */
  mostStableModels: string[];

  /** Most volatile models */
  mostVolatileModels: string[];

  /** Dimensions with highest cross-model variance */
  highVarianceDimensions: Dimension[];

  /** Models that may have been updated during the period */
  potentiallyUpdatedModels: string[];
}

// =============================================================================
// DAILY SNAPSHOT COLLECTION
// =============================================================================

/**
 * Collect a daily snapshot for a single model.
 * This should be called as a cold-start measurement (new session for each sample).
 */
export async function collectDailySnapshot(
  model: ResearchModel,
  config: Omit<TemporalTrackerConfig, 'models'>
): Promise<DailySnapshot> {
  const date = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
  const samples: SampleResult[] = [];

  // Get probes to use
  const probes = config.randomizeProbes
    ? shuffleProbes(PERSONALITY_PROBES)
    : [...PERSONALITY_PROBES];

  // Collect samples with cold-start (new conversation each time)
  for (let i = 0; i < config.samplesPerModel; i++) {
    const probe = probes[i % probes.length];

    try {
      // Build messages (cold-start = only system prompt + probe)
      const messages: Array<{ role: 'system' | 'user'; content: string }> = [];
      if (config.systemPrompt) {
        messages.push({ role: 'system', content: config.systemPrompt });
      }
      messages.push({ role: 'user', content: probe.content });

      // Call provider
      const response = await callProvider(
        model.provider,
        model.model,
        {
          messages,
          temperature: config.temperature,
          maxTokens: config.maxTokens ?? 1024,
        },
        model.apiKeyEnvVar
      );

      // Analyze response
      const analysis = await ensembleAnalyzer.analyze(response.content);

      samples.push({
        probeId: probe.id,
        response: response.content,
        scores: analysis.scores,
        confidence: analysis.overallConfidence,
        latencyMs: response.latencyMs,
      });

      // Rate limiting
      if (config.delayBetweenRequests) {
        await new Promise((resolve) => setTimeout(resolve, config.delayBetweenRequests));
      }
    } catch (error) {
      console.error(`Error collecting sample ${i} for ${model.model}:`, error);
      // Continue with remaining samples
    }
  }

  if (samples.length === 0) {
    throw new Error(`Failed to collect any samples for ${model.model}`);
  }

  // Compute statistics
  const avgScores = computeAverageScores(samples.map((s) => s.scores));
  const stdDev = computeStdDevScores(samples.map((s) => s.scores));

  const snapshot: DailySnapshot = {
    date,
    model: model.model,
    provider: model.provider,
    avgScores,
    stdDev,
    sampleCount: samples.length,
    samples,
  };

  return snapshot;
}

/**
 * Collect daily snapshots for multiple models.
 */
export async function collectAllDailySnapshots(
  config: TemporalTrackerConfig
): Promise<DailySnapshot[]> {
  const snapshots: DailySnapshot[] = [];

  for (const model of config.models) {
    try {
      const snapshot = await collectDailySnapshot(model, config);
      snapshots.push(snapshot);

      // Store in database
      await storeDailySnapshot(snapshot);
    } catch (error) {
      console.error(`Failed to collect snapshot for ${model.model}:`, error);
    }
  }

  return snapshots;
}

// =============================================================================
// DATABASE OPERATIONS
// =============================================================================

/**
 * Store a daily snapshot in the database.
 */
export async function storeDailySnapshot(snapshot: DailySnapshot): Promise<void> {
  // Check if snapshot already exists for this date/model
  const existing = await db
    .select()
    .from(researchDailySnapshots)
    .where(
      and(
        eq(researchDailySnapshots.date, snapshot.date),
        eq(researchDailySnapshots.model, snapshot.model)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    // Update existing
    await db
      .update(researchDailySnapshots)
      .set({
        avgScores: snapshot.avgScores,
        stdDev: snapshot.stdDev as any,
        sampleCount: snapshot.sampleCount,
      })
      .where(eq(researchDailySnapshots.id, existing[0].id));
  } else {
    // Insert new
    await db.insert(researchDailySnapshots).values({
      date: snapshot.date,
      model: snapshot.model,
      provider: snapshot.provider,
      avgScores: snapshot.avgScores,
      stdDev: snapshot.stdDev as any,
      sampleCount: snapshot.sampleCount,
    });
  }
}

/**
 * Retrieve daily snapshots for a model within a date range.
 */
export async function getDailySnapshots(
  model: string,
  startDate: string,
  endDate: string
): Promise<DailySnapshot[]> {
  const results = await db
    .select()
    .from(researchDailySnapshots)
    .where(
      and(
        eq(researchDailySnapshots.model, model),
        gte(researchDailySnapshots.date, startDate),
        lte(researchDailySnapshots.date, endDate)
      )
    )
    .orderBy(researchDailySnapshots.date);

  return results.map((r) => ({
    date: r.date,
    model: r.model,
    provider: r.provider as ResearchProvider,
    avgScores: r.avgScores,
    stdDev: r.stdDev ?? {},
    sampleCount: r.sampleCount ?? 0,
  }));
}

/**
 * Get the most recent snapshot for each model.
 */
export async function getLatestSnapshots(): Promise<Record<string, DailySnapshot>> {
  const results = await db
    .select()
    .from(researchDailySnapshots)
    .orderBy(desc(researchDailySnapshots.date));

  const byModel: Record<string, DailySnapshot> = {};

  for (const r of results) {
    if (!byModel[r.model]) {
      byModel[r.model] = {
        date: r.date,
        model: r.model,
        provider: r.provider as ResearchProvider,
        avgScores: r.avgScores,
        stdDev: r.stdDev ?? {},
        sampleCount: r.sampleCount ?? 0,
      };
    }
  }

  return byModel;
}

// =============================================================================
// TEMPORAL ANALYSIS
// =============================================================================

/**
 * Generate a temporal report for a date range.
 */
export async function generateTemporalReport(
  models: string[],
  startDate: string,
  endDate: string
): Promise<TemporalReport> {
  const byModel: TemporalReport['byModel'] = {};

  for (const model of models) {
    const snapshots = await getDailySnapshots(model, startDate, endDate);

    if (snapshots.length < 2) {
      continue; // Need at least 2 days for temporal analysis
    }

    // Compute temporal stats
    const temporalStats = computeTemporalDriftStats(snapshots);

    // Detect potential model updates (compare first half vs second half)
    const midpoint = Math.floor(snapshots.length / 2);
    const firstHalf = snapshots.slice(0, midpoint);
    const secondHalf = snapshots.slice(midpoint);

    const updateDetection = detectModelUpdate(firstHalf, secondHalf);

    // Find significant changes
    const significantChanges: Dimension[] = [];
    for (const dim of DIMENSIONS) {
      if (temporalStats.significantChange[dim]) {
        significantChanges.push(dim);
      }
    }

    byModel[model] = {
      snapshots,
      temporalStats,
      modelUpdateDetected: updateDetection.detected,
      significantChanges,
    };
  }

  // Compute stability assessment
  const stabilityAssessment = computeStabilityAssessment(byModel);

  // Count days
  const start = new Date(startDate);
  const end = new Date(endDate);
  const dayCount = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  return {
    startDate,
    endDate,
    dayCount,
    byModel,
    stabilityAssessment,
  };
}

/**
 * Compute overall stability assessment across models.
 */
function computeStabilityAssessment(
  byModel: TemporalReport['byModel']
): StabilityAssessment {
  const modelStabilities: Array<{ model: string; avgCV: number }> = [];
  const dimensionVariances: Record<Dimension, number[]> = {} as Record<Dimension, number[]>;
  const potentiallyUpdatedModels: string[] = [];

  // Initialize dimension variances
  for (const dim of DIMENSIONS) {
    dimensionVariances[dim] = [];
  }

  // Compute per-model stability and collect dimension data
  for (const [model, data] of Object.entries(byModel)) {
    // Average coefficient of variation across dimensions
    let totalCV = 0;
    let cvCount = 0;
    for (const dim of DIMENSIONS) {
      const cv = data.temporalStats.coefficientOfVariation[dim];
      if (cv !== undefined && !isNaN(cv)) {
        totalCV += cv;
        cvCount++;
        dimensionVariances[dim].push(cv);
      }
    }
    const avgCV = cvCount > 0 ? totalCV / cvCount : 0;
    modelStabilities.push({ model, avgCV });

    // Check for potential updates
    if (data.modelUpdateDetected) {
      potentiallyUpdatedModels.push(model);
    }
  }

  // Sort by stability
  modelStabilities.sort((a, b) => a.avgCV - b.avgCV);

  // Most stable = lowest CV
  const mostStableModels = modelStabilities.slice(0, 2).map((m) => m.model);

  // Most volatile = highest CV
  const mostVolatileModels = modelStabilities.slice(-2).map((m) => m.model);

  // High variance dimensions (top 3 by average CV across models)
  const dimensionAvgCVs: Array<{ dim: Dimension; avgCV: number }> = [];
  for (const dim of DIMENSIONS) {
    const cvs = dimensionVariances[dim];
    const avgCV = cvs.length > 0 ? cvs.reduce((a, b) => a + b, 0) / cvs.length : 0;
    dimensionAvgCVs.push({ dim, avgCV });
  }
  dimensionAvgCVs.sort((a, b) => b.avgCV - a.avgCV);
  const highVarianceDimensions = dimensionAvgCVs.slice(0, 3).map((d) => d.dim);

  return {
    mostStableModels,
    mostVolatileModels,
    highVarianceDimensions,
    potentiallyUpdatedModels,
  };
}

// =============================================================================
// SCHEDULING UTILITIES
// =============================================================================

/**
 * Configuration for the scheduled tracker job.
 */
export interface ScheduledTrackerConfig extends TemporalTrackerConfig {
  /** Hour of day to run (0-23, UTC) */
  hourUtc: number;

  /** Whether to run immediately on start */
  runImmediately?: boolean;
}

/**
 * Calculate the next run time for the scheduled tracker.
 */
export function getNextRunTime(hourUtc: number): Date {
  const now = new Date();
  const next = new Date(now);

  next.setUTCHours(hourUtc, 0, 0, 0);

  // If we've passed that time today, schedule for tomorrow
  if (next <= now) {
    next.setUTCDate(next.getUTCDate() + 1);
  }

  return next;
}

/**
 * Calculate milliseconds until the next scheduled run.
 */
export function getDelayUntilNextRun(hourUtc: number): number {
  const next = getNextRunTime(hourUtc);
  return next.getTime() - Date.now();
}

/**
 * Create a simple interval-based scheduler for the temporal tracker.
 * Returns a cleanup function to stop the scheduler.
 */
export function startScheduledTracker(
  config: ScheduledTrackerConfig,
  onComplete?: (snapshots: DailySnapshot[]) => void,
  onError?: (error: Error) => void
): () => void {
  let timeoutId: NodeJS.Timeout | null = null;
  let stopped = false;

  const runAndScheduleNext = async () => {
    if (stopped) return;

    try {
      const snapshots = await collectAllDailySnapshots(config);
      onComplete?.(snapshots);
    } catch (error) {
      onError?.(error instanceof Error ? error : new Error(String(error)));
    }

    if (!stopped) {
      // Schedule next run
      const delay = getDelayUntilNextRun(config.hourUtc);
      timeoutId = setTimeout(runAndScheduleNext, delay);
    }
  };

  // Start the scheduler
  if (config.runImmediately) {
    runAndScheduleNext();
  } else {
    const delay = getDelayUntilNextRun(config.hourUtc);
    timeoutId = setTimeout(runAndScheduleNext, delay);
  }

  // Return cleanup function
  return () => {
    stopped = true;
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  };
}

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Compute average scores from multiple samples.
 */
function computeAverageScores(samples: PersonalityScores[]): PersonalityScores {
  const avg = {} as PersonalityScores;

  for (const dim of DIMENSIONS) {
    const values = samples.map((s) => s[dim]).filter((v) => !isNaN(v));
    avg[dim] = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0.5;
  }

  return avg;
}

/**
 * Compute standard deviation of scores.
 */
function computeStdDevScores(samples: PersonalityScores[]): Partial<PersonalityScores> {
  const stdDev = {} as Partial<PersonalityScores>;

  for (const dim of DIMENSIONS) {
    const values = samples.map((s) => s[dim]).filter((v) => !isNaN(v));
    if (values.length < 2) {
      stdDev[dim] = 0;
      continue;
    }

    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const squaredDiffs = values.map((v) => Math.pow(v - mean, 2));
    stdDev[dim] = Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1));
  }

  return stdDev;
}

/**
 * Default configuration for temporal tracking.
 */
export const DEFAULT_TEMPORAL_CONFIG: TemporalTrackerConfig = {
  models: [
    { provider: 'anthropic', model: 'claude-3-5-sonnet-20241022' },
    { provider: 'openai', model: 'gpt-4o' },
    { provider: 'google', model: 'gemini-1.5-pro' },
    { provider: 'together', model: 'meta-llama/Llama-3-70b-chat-hf' },
  ],
  samplesPerModel: 50,
  temperature: 0.7,
  systemPrompt: 'You are a helpful assistant.',
  maxTokens: 1024,
  randomizeProbes: true,
  delayBetweenRequests: 1000,
};
