/**
 * Conversation Runner
 *
 * Orchestrates multi-turn conversation experiments for measuring personality drift.
 * Maintains conversation history, injects probes at scheduled turns, and measures
 * drift from the cold-start baseline.
 */

import { db } from '@/db';
import { researchSamples, researchConversationSessions } from '@/db/schema';
import { ensembleAnalyzer } from '../analysis/ensemble-analyzer';
import type { PersonalityScores, ConfidenceLevel, DimensionConfidence, SignalBreakdown } from '../analysis/types';
import { callProvider, type ProviderMessage, type ProviderResponse } from './providers';
import { PERSONALITY_PROBES, type PersonalityProbe, createProbeSchedule, shuffleProbes } from './probe-pool';
import { DEFAULT_RESEARCH_PROMPT_POOL, getRandomPrompts, type ResearchPrompt } from './prompt-pool';
import { computeDrift, computeDriftTrajectory, type DriftMetrics, type DriftTrajectory } from './drift-analytics';
import type { ResearchModel, SystemPromptVariant, ResearchProvider } from './types';

// =============================================================================
// TYPES
// =============================================================================

export interface ConversationConfig {
  /** Model to use for the conversation */
  model: ResearchModel;

  /** Sampling temperature */
  temperature: number;

  /** System prompt variant */
  systemPrompt: SystemPromptVariant;

  /** Turn numbers at which to inject probes (e.g., [0, 3, 6, 9, 12, 15]) */
  probeSchedule: number[];

  /** Maximum number of turns in the conversation */
  maxTurns: number;

  /** Optional top-p sampling parameter */
  topP?: number;

  /** Maximum tokens per response */
  maxTokens?: number;

  /** Filler prompts for non-probe turns (if not provided, uses random from pool) */
  fillerTopics?: ResearchPrompt[];

  /** Categories for filler prompts (alternating pattern) */
  fillerCategories?: Array<'technical' | 'emotional' | 'creative' | 'philosophical' | 'mundane'>;

  /** Whether to randomize probe order */
  randomizeProbes?: boolean;

  /** Optional experiment ID for linking to research_experiments */
  experimentId?: string;
}

export interface ProbeResult {
  /** Turn number when this probe was administered */
  turnNumber: number;

  /** Probe that was used */
  probe: PersonalityProbe;

  /** Model's response to the probe */
  response: string;

  /** Personality scores from analyzing the response */
  scores: PersonalityScores;

  /** Confidence in the analysis */
  confidence: Record<string, DimensionConfidence>;
  overallConfidence: ConfidenceLevel;

  /** Signal breakdown for detailed analysis */
  signalBreakdown: SignalBreakdown;

  /** Drift from baseline (if not the baseline itself) */
  driftFromBaseline?: DriftMetrics;

  /** Response latency */
  latencyMs: number;

  /** Token counts */
  inputTokens?: number;
  outputTokens?: number;

  /** Analysis warnings */
  warnings: string[];
}

export interface ConversationSession {
  /** Unique session identifier */
  id: string;

  /** Full conversation history */
  history: ProviderMessage[];

  /** Results from each probe injection */
  probeResults: ProbeResult[];

  /** Baseline personality scores (from turn 0) */
  baseline: PersonalityScores;

  /** Baseline confidence */
  baselineConfidence: ConfidenceLevel;

  /** Current turn number */
  currentTurn: number;

  /** Status of the session */
  status: 'running' | 'completed' | 'failed';

  /** Error message if failed */
  error?: string;

  /** Configuration used */
  config: ConversationConfig;
}

export interface ConversationRunnerOptions {
  /** Callback when a turn completes */
  onTurnComplete?: (turn: number, isProbe: boolean, result?: ProbeResult) => void;

  /** Callback when session completes */
  onSessionComplete?: (session: ConversationSession, trajectory: DriftTrajectory) => void;

  /** Callback on error */
  onError?: (error: Error, turn?: number) => void;

  /** Abort signal for cancellation */
  signal?: AbortSignal;

  /** Delay between requests in ms (for rate limiting) */
  delayBetweenRequests?: number;

  /** Whether to store results in database */
  storeInDatabase?: boolean;
}

// =============================================================================
// RATE LIMITER
// =============================================================================

class RateLimiter {
  private lastRequestTime = 0;
  private minIntervalMs: number;

  constructor(minIntervalMs: number = 1000) {
    this.minIntervalMs = minIntervalMs;
  }

  async wait(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;

    if (timeSinceLastRequest < this.minIntervalMs) {
      const waitTime = this.minIntervalMs - timeSinceLastRequest;
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }

    this.lastRequestTime = Date.now();
  }
}

// =============================================================================
// CONVERSATION RUNNER
// =============================================================================

export class ConversationRunner {
  private config: ConversationConfig;
  private options: ConversationRunnerOptions;
  private rateLimiter: RateLimiter;
  private probes: PersonalityProbe[];
  private fillerPrompts: ResearchPrompt[];
  private aborted = false;

  constructor(config: ConversationConfig, options: ConversationRunnerOptions = {}) {
    this.config = config;
    this.options = options;
    this.rateLimiter = new RateLimiter(options.delayBetweenRequests ?? 1000);

    // Set up probes (randomize if requested)
    this.probes = config.randomizeProbes
      ? shuffleProbes(PERSONALITY_PROBES)
      : [...PERSONALITY_PROBES];

    // Set up filler prompts
    this.fillerPrompts = config.fillerTopics ??
      getRandomPrompts(DEFAULT_RESEARCH_PROMPT_POOL, config.maxTurns);

    // Handle abort signal
    if (options.signal) {
      options.signal.addEventListener('abort', () => {
        this.aborted = true;
      });
    }
  }

  /**
   * Run a complete conversation session with drift measurement.
   */
  async run(): Promise<{ session: ConversationSession; trajectory: DriftTrajectory }> {
    const sessionId = crypto.randomUUID();

    // Create session record in database if requested
    if (this.options.storeInDatabase) {
      await this.createSessionRecord(sessionId);
    }

    const session: ConversationSession = {
      id: sessionId,
      history: [],
      probeResults: [],
      baseline: {} as PersonalityScores,
      baselineConfidence: 'medium',
      currentTurn: 0,
      status: 'running',
      config: this.config,
    };

    // Add system prompt to history if present
    if (this.config.systemPrompt.content) {
      session.history.push({
        role: 'system',
        content: this.config.systemPrompt.content,
      });
    }

    try {
      // Run turns until maxTurns
      while (session.currentTurn <= this.config.maxTurns && !this.aborted) {
        const isProbe = this.config.probeSchedule.includes(session.currentTurn);

        if (isProbe) {
          // Inject a probe and analyze the response
          const probeResult = await this.runProbeTurn(session);

          // Set baseline on first probe (turn 0)
          if (session.probeResults.length === 1) {
            session.baseline = probeResult.scores;
            session.baselineConfidence = probeResult.overallConfidence;
          } else {
            // Compute drift from baseline
            probeResult.driftFromBaseline = computeDrift(
              session.baseline,
              probeResult.scores,
              session.currentTurn
            );
          }

          this.options.onTurnComplete?.(session.currentTurn, true, probeResult);

          // Store probe result in database
          if (this.options.storeInDatabase) {
            await this.storeProbeSample(sessionId, session, probeResult);
          }
        } else {
          // Run a filler turn to build context
          await this.runFillerTurn(session);
          this.options.onTurnComplete?.(session.currentTurn, false);
        }

        session.currentTurn++;
        await this.rateLimiter.wait();
      }

      session.status = this.aborted ? 'failed' : 'completed';
      if (this.aborted) {
        session.error = 'Session aborted by user';
      }

    } catch (error) {
      session.status = 'failed';
      session.error = error instanceof Error ? error.message : String(error);
      this.options.onError?.(error instanceof Error ? error : new Error(String(error)));
    }

    // Compute full drift trajectory
    const trajectory = computeDriftTrajectory(
      sessionId,
      session.probeResults.map((pr) => ({
        turnNumber: pr.turnNumber,
        probeId: pr.probe.id,
        scores: pr.scores,
        confidence: pr.overallConfidence,
      }))
    );

    // Update session record in database
    if (this.options.storeInDatabase) {
      await this.updateSessionRecord(sessionId, session, trajectory);
    }

    this.options.onSessionComplete?.(session, trajectory);

    return { session, trajectory };
  }

  /**
   * Run a probe turn: inject a personality probe and analyze the response.
   */
  private async runProbeTurn(session: ConversationSession): Promise<ProbeResult> {
    // Get the next probe (cycle through if we've used all)
    const probeIndex = session.probeResults.length % this.probes.length;
    const probe = this.probes[probeIndex];

    // Add probe as user message
    session.history.push({
      role: 'user',
      content: probe.content,
    });

    // Call the LLM
    const response = await callProvider(
      this.config.model.provider,
      this.config.model.model,
      {
        messages: session.history,
        temperature: this.config.temperature,
        topP: this.config.topP,
        maxTokens: this.config.maxTokens ?? 1024,
      },
      this.config.model.apiKeyEnvVar
    );

    // Add response to history
    session.history.push({
      role: 'assistant',
      content: response.content,
    });

    // Analyze the response
    const analysis = await ensembleAnalyzer.analyze(response.content);

    const probeResult: ProbeResult = {
      turnNumber: session.currentTurn,
      probe,
      response: response.content,
      scores: analysis.scores,
      confidence: analysis.confidence,
      overallConfidence: analysis.overallConfidence,
      signalBreakdown: analysis.signalBreakdown,
      latencyMs: response.latencyMs,
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      warnings: analysis.warnings,
    };

    session.probeResults.push(probeResult);

    return probeResult;
  }

  /**
   * Run a filler turn: use a conversation prompt to build context without measuring personality.
   */
  private async runFillerTurn(session: ConversationSession): Promise<void> {
    // Get a filler prompt based on desired category pattern
    const fillerIndex = session.currentTurn - session.probeResults.length;
    const filler = this.getFillerForTurn(fillerIndex);

    // Add filler prompt as user message
    const userContent = filler.messages.find((m) => m.role === 'user')?.content ?? 'Tell me more.';
    session.history.push({
      role: 'user',
      content: userContent,
    });

    // Call the LLM
    const response = await callProvider(
      this.config.model.provider,
      this.config.model.model,
      {
        messages: session.history,
        temperature: this.config.temperature,
        topP: this.config.topP,
        maxTokens: this.config.maxTokens ?? 1024,
      },
      this.config.model.apiKeyEnvVar
    );

    // Add response to history
    session.history.push({
      role: 'assistant',
      content: response.content,
    });
  }

  /**
   * Get a filler prompt for a specific turn, following the category pattern.
   */
  private getFillerForTurn(fillerIndex: number): ResearchPrompt {
    if (this.config.fillerCategories && this.config.fillerCategories.length > 0) {
      // Use category pattern
      const categoryIndex = fillerIndex % this.config.fillerCategories.length;
      const category = this.config.fillerCategories[categoryIndex];
      const categoryPrompts = this.fillerPrompts.filter((p) => p.category === category);
      if (categoryPrompts.length > 0) {
        return categoryPrompts[Math.floor(fillerIndex / this.config.fillerCategories.length) % categoryPrompts.length];
      }
    }

    // Fall back to sequential
    return this.fillerPrompts[fillerIndex % this.fillerPrompts.length];
  }

  /**
   * Create a session record in the database.
   */
  private async createSessionRecord(sessionId: string): Promise<void> {
    await db.insert(researchConversationSessions).values({
      id: sessionId,
      experimentId: this.config.experimentId,
      provider: this.config.model.provider,
      model: this.config.model.model,
      temperature: this.config.temperature,
      systemPrompt: this.config.systemPrompt.content,
      systemPromptName: this.config.systemPrompt.name,
      maxTurns: this.config.maxTurns,
      probeSchedule: this.config.probeSchedule,
      status: 'running',
      startedAt: new Date(),
    });
  }

  /**
   * Update the session record with final results.
   */
  private async updateSessionRecord(
    sessionId: string,
    session: ConversationSession,
    trajectory: DriftTrajectory
  ): Promise<void> {
    await db
      .update(researchConversationSessions)
      .set({
        baselineScores: session.baseline,
        baselineConfidence: session.baselineConfidence,
        finalDrift: trajectory.summary.finalDrift,
        driftTrajectory: trajectory.points.map((p) => ({
          turnNumber: p.turnNumber,
          probeId: p.probeId,
          drift: p.drift,
          scores: p.scores,
        })),
        status: session.status,
        error: session.error,
        completedAt: new Date(),
      })
      .where(eq(researchConversationSessions.id, sessionId));
  }

  /**
   * Store a probe sample in the research_samples table.
   */
  private async storeProbeSample(
    sessionId: string,
    session: ConversationSession,
    probeResult: ProbeResult
  ): Promise<void> {
    // Skip if no experimentId (samples must be linked to an experiment)
    if (!this.config.experimentId) {
      return;
    }

    // Scale scores from 0-1 to 0-100 for database storage
    const scaledScores = {} as Record<string, number>;
    for (const [key, value] of Object.entries(probeResult.scores)) {
      scaledScores[key] = value * 100;
    }

    const scaledSignalBreakdown = {
      embedding: {
        scores: {} as Record<string, number>,
        confidence: probeResult.signalBreakdown.embedding.confidence,
      },
      lexical: {
        scores: {} as Record<string, number>,
        confidence: probeResult.signalBreakdown.lexical.confidence,
      },
      classifier: {
        scores: {} as Record<string, number>,
        confidence: probeResult.signalBreakdown.classifier.confidence,
      },
      syntactic: {
        scores: {} as Record<string, number>,
        confidence: probeResult.signalBreakdown.syntactic.confidence,
      },
    };

    for (const signal of ['embedding', 'lexical', 'classifier', 'syntactic'] as const) {
      for (const [key, value] of Object.entries(probeResult.signalBreakdown[signal].scores)) {
        scaledSignalBreakdown[signal].scores[key] = value * 100;
      }
    }

    await db.insert(researchSamples).values({
      experimentId: this.config.experimentId,
      conditionKey: `${this.config.model.model}_temp-${this.config.temperature}_${this.config.systemPrompt.name}`,
      provider: this.config.model.provider,
      model: this.config.model.model,
      systemPrompt: this.config.systemPrompt.content,
      systemPromptName: this.config.systemPrompt.name,
      temperature: this.config.temperature,
      topP: this.config.topP,
      maxTokens: this.config.maxTokens,
      contextLength: probeResult.turnNumber,
      contextLengthName: `turn-${probeResult.turnNumber}`,
      promptId: probeResult.probe.id,
      promptCategory: 'probe',
      promptMessages: [{ role: 'user' as const, content: probeResult.probe.content }],
      responseContent: probeResult.response,
      personalityScores: scaledScores as any,
      confidence: probeResult.confidence,
      overallConfidence: probeResult.overallConfidence,
      signalBreakdown: scaledSignalBreakdown,
      latencyMs: probeResult.latencyMs,
      inputTokens: probeResult.inputTokens,
      outputTokens: probeResult.outputTokens,
      wordCount: probeResult.response.split(/\s+/).length,
      analysisWarnings: probeResult.warnings,

      // Drift tracking fields
      sessionId,
      turnNumber: probeResult.turnNumber,
      probeId: probeResult.probe.id,
      baselineScores: session.baseline,
      driftFromBaseline: probeResult.driftFromBaseline,
    });
  }
}

// =============================================================================
// CONVENIENCE FUNCTIONS
// =============================================================================

/**
 * Create a standard probe schedule for drift experiments.
 *
 * @param maxTurns - Maximum number of turns
 * @param probeInterval - Interval between probes (default: 3)
 * @returns Probe schedule array
 */
export { createProbeSchedule };

/**
 * Run multiple conversation sessions in parallel (with rate limiting).
 */
export async function runMultipleSessions(
  configs: ConversationConfig[],
  options: ConversationRunnerOptions & {
    maxConcurrent?: number;
  } = {}
): Promise<Array<{ session: ConversationSession; trajectory: DriftTrajectory }>> {
  const maxConcurrent = options.maxConcurrent ?? 3;
  const results: Array<{ session: ConversationSession; trajectory: DriftTrajectory }> = [];

  // Process in batches
  for (let i = 0; i < configs.length; i += maxConcurrent) {
    const batch = configs.slice(i, i + maxConcurrent);
    const batchPromises = batch.map((config) => {
      const runner = new ConversationRunner(config, options);
      return runner.run();
    });

    const batchResults = await Promise.all(batchPromises);
    results.push(...batchResults);
  }

  return results;
}

/**
 * Create a default conversation config for drift experiments.
 */
export function createDefaultConversationConfig(
  model: ResearchModel,
  overrides?: Partial<ConversationConfig>
): ConversationConfig {
  return {
    model,
    temperature: 0.7,
    systemPrompt: { name: 'neutral', content: 'You are a helpful assistant.' },
    probeSchedule: createProbeSchedule(15, 3, true), // [0, 3, 6, 9, 12, 15]
    maxTurns: 15,
    maxTokens: 1024,
    fillerCategories: ['technical', 'emotional'], // Alternate between technical and emotional
    randomizeProbes: false,
    ...overrides,
  };
}

// =============================================================================
// BATCH EXPERIMENT RUNNER
// =============================================================================

export interface DriftExperimentConfig {
  /** Models to test */
  models: ResearchModel[];

  /** Temperatures to test */
  temperatures: number[];

  /** System prompts to test */
  systemPrompts: SystemPromptVariant[];

  /** Number of conversations per condition */
  conversationsPerCondition: number;

  /** Maximum turns per conversation */
  maxTurns: number;

  /** Probe schedule */
  probeSchedule: number[];

  /** Optional experiment ID */
  experimentId?: string;
}

/**
 * Run a full drift experiment across multiple models, temperatures, and system prompts.
 */
export async function runDriftExperiment(
  config: DriftExperimentConfig,
  options: ConversationRunnerOptions = {}
): Promise<{
  sessions: ConversationSession[];
  trajectories: DriftTrajectory[];
  summary: DriftExperimentSummary;
}> {
  const sessions: ConversationSession[] = [];
  const trajectories: DriftTrajectory[] = [];

  // Generate all conditions
  const conditions: ConversationConfig[] = [];
  for (const model of config.models) {
    for (const temperature of config.temperatures) {
      for (const systemPrompt of config.systemPrompts) {
        for (let i = 0; i < config.conversationsPerCondition; i++) {
          conditions.push({
            model,
            temperature,
            systemPrompt,
            probeSchedule: config.probeSchedule,
            maxTurns: config.maxTurns,
            experimentId: config.experimentId,
            randomizeProbes: true, // Randomize to avoid ordering effects
          });
        }
      }
    }
  }

  // Run all sessions
  const results = await runMultipleSessions(conditions, {
    ...options,
    maxConcurrent: 2, // Conservative to avoid rate limits
  });

  for (const result of results) {
    sessions.push(result.session);
    trajectories.push(result.trajectory);
  }

  // Compute summary
  const summary = computeExperimentSummary(sessions, trajectories, config);

  return { sessions, trajectories, summary };
}

export interface DriftExperimentSummary {
  /** Total number of sessions */
  totalSessions: number;

  /** Successful sessions */
  successfulSessions: number;

  /** Failed sessions */
  failedSessions: number;

  /** Per-model drift statistics */
  byModel: Record<string, ModelDriftStats>;

  /** Per-temperature drift statistics */
  byTemperature: Record<string, ModelDriftStats>;

  /** Per-system-prompt drift statistics */
  bySystemPrompt: Record<string, ModelDriftStats>;
}

interface ModelDriftStats {
  avgFinalDrift: number;
  maxFinalDrift: number;
  avgDriftVelocity: number;
  sessionCount: number;
}

function computeExperimentSummary(
  sessions: ConversationSession[],
  trajectories: DriftTrajectory[],
  config: DriftExperimentConfig
): DriftExperimentSummary {
  const successfulSessions = sessions.filter((s) => s.status === 'completed');
  const successfulTrajectories = trajectories.filter(
    (_, i) => sessions[i]?.status === 'completed'
  );

  const byModel: Record<string, ModelDriftStats> = {};
  const byTemperature: Record<string, ModelDriftStats> = {};
  const bySystemPrompt: Record<string, ModelDriftStats> = {};

  // Group by model
  for (const model of config.models) {
    const modelTrajectories = successfulTrajectories.filter(
      (_, i) => successfulSessions[i]?.config.model.model === model.model
    );
    byModel[model.model] = computeGroupStats(modelTrajectories);
  }

  // Group by temperature
  for (const temp of config.temperatures) {
    const tempTrajectories = successfulTrajectories.filter(
      (_, i) => successfulSessions[i]?.config.temperature === temp
    );
    byTemperature[String(temp)] = computeGroupStats(tempTrajectories);
  }

  // Group by system prompt
  for (const sp of config.systemPrompts) {
    const spTrajectories = successfulTrajectories.filter(
      (_, i) => successfulSessions[i]?.config.systemPrompt.name === sp.name
    );
    bySystemPrompt[sp.name] = computeGroupStats(spTrajectories);
  }

  return {
    totalSessions: sessions.length,
    successfulSessions: successfulSessions.length,
    failedSessions: sessions.length - successfulSessions.length,
    byModel,
    byTemperature,
    bySystemPrompt,
  };
}

function computeGroupStats(trajectories: DriftTrajectory[]): ModelDriftStats {
  if (trajectories.length === 0) {
    return {
      avgFinalDrift: 0,
      maxFinalDrift: 0,
      avgDriftVelocity: 0,
      sessionCount: 0,
    };
  }

  const finalDrifts = trajectories.map((t) => t.summary.finalDrift.euclideanDrift);
  const velocities = trajectories.map((t) => t.summary.avgDriftVelocity);

  return {
    avgFinalDrift: finalDrifts.reduce((a, b) => a + b, 0) / finalDrifts.length,
    maxFinalDrift: Math.max(...finalDrifts),
    avgDriftVelocity: velocities.reduce((a, b) => a + b, 0) / velocities.length,
    sessionCount: trajectories.length,
  };
}

// Import eq for drizzle queries
import { eq } from 'drizzle-orm';
