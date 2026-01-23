/**
 * BullMQ-based analysis queue.
 * Provides reliable job processing with automatic retries, concurrency control,
 * and proper separation between API server and worker processes.
 */

import { Queue, Worker, Job } from 'bullmq';
import { db } from '@/db';
import { sessions, personas } from '@/db/schema';
import { eq } from 'drizzle-orm';
import {
  analyzePersonality,
  analyzePersonalityDetailed,
  extractResponseText,
  type PersonalityScores,
} from '@/lib/persona/analyzer';
import { calculateDrift, getDimensionsExceedingTolerance } from '@/lib/persona/drift';
import { checkAndCreateAlerts, buildFlagReason } from '@/lib/persona/alerts';
import { getRedis } from '@/lib/redis';

const QUEUE_NAME = 'lindr-analysis';

// Redis connection options from environment
function getRedisConnection() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error('REDIS_URL is required for BullMQ');
  }

  // Parse the URL to extract components
  const url = new URL(redisUrl);
  return {
    host: url.hostname,
    port: parseInt(url.port) || 6379,
    password: url.password || undefined,
    username: url.username || undefined,
    // Use TLS for production Redis (Railway uses rediss://)
    tls: url.protocol === 'rediss:' ? {} : undefined,
  };
}

// Singleton queue instance for the API server
let analysisQueue: Queue | null = null;

/**
 * Get or create the analysis queue (for enqueueing jobs from API).
 */
export function getAnalysisQueue(): Queue {
  if (!analysisQueue) {
    analysisQueue = new Queue(QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: {
          count: 1000, // Keep last 1000 completed jobs
          age: 24 * 60 * 60, // Keep for 24 hours
        },
        removeOnFail: {
          count: 5000, // Keep last 5000 failed jobs for debugging
        },
      },
    });
  }
  return analysisQueue;
}

/**
 * Add a session to the analysis queue.
 * Called from the API server when a session is captured.
 */
export async function enqueueAnalysis(sessionId: string): Promise<string> {
  const queue = getAnalysisQueue();
  const job = await queue.add(
    'analyze-session',
    { sessionId },
    {
      jobId: `session:${sessionId}`, // Prevent duplicate jobs for same session
    }
  );
  return job.id ?? sessionId;
}

// ============================================================================
// Analyze Text Job Types (for /api/v1/analyze endpoints)
// ============================================================================

/**
 * Job data for single text analysis.
 */
export interface AnalyzeTextJobData {
  analysisId: string;
  orgId: string;
  text: string;
  includeDetails: boolean;
}

/**
 * Job data for batch text analysis.
 */
export interface AnalyzeBatchJobData {
  batchId: string;
  orgId: string;
  texts: Array<{ id: string; content: string }>;
  includeDetails: boolean;
}

/**
 * Add a single text analysis job to the queue.
 * Called from /api/v1/analyze endpoint.
 */
export async function enqueueAnalyzeText(data: AnalyzeTextJobData): Promise<string> {
  const queue = getAnalysisQueue();
  const job = await queue.add('analyze-text', data, {
    jobId: `analyze:${data.analysisId}`,
  });
  return job.id ?? data.analysisId;
}

/**
 * Add a batch text analysis job to the queue.
 * Called from /api/v1/analyze/batch endpoint.
 */
export async function enqueueAnalyzeBatch(data: AnalyzeBatchJobData): Promise<string> {
  const queue = getAnalysisQueue();
  const job = await queue.add('analyze-batch', data, {
    jobId: `analyze-batch:${data.batchId}`,
  });
  return job.id ?? data.batchId;
}

/**
 * Get queue statistics for monitoring.
 */
export async function getQueueStats() {
  const queue = getAnalysisQueue();
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    queue.getWaitingCount(),
    queue.getActiveCount(),
    queue.getCompletedCount(),
    queue.getFailedCount(),
    queue.getDelayedCount(),
  ]);

  return { waiting, active, completed, failed, delayed };
}

/**
 * Process a single session: analyze, calculate drift, create alerts if needed.
 * This is the core processing logic extracted from the old cron job.
 */
async function processSession(session: typeof sessions.$inferSelect): Promise<void> {
  // Extract response text for analysis
  const responseText = extractResponseText(session.responsePayload);

  if (!responseText || responseText.trim().length === 0) {
    // Update session with neutral scores to mark as processed
    const neutralScores: PersonalityScores = {
      openness: 50,
      conscientiousness: 50,
      extraversion: 50,
      agreeableness: 50,
      neuroticism: 50,
      assertiveness: 50,
      ambition: 50,
      resilience: 50,
      integrity: 50,
      curiosity: 50,
    };

    await db
      .update(sessions)
      .set({
        personalityScores: neutralScores,
        driftScore: null,
        driftDetails: null,
        flagged: false,
      })
      .where(eq(sessions.id, session.id));

    return;
  }

  // Analyze personality from response text
  const scores = await analyzePersonality(responseText);

  // If session has an associated persona, calculate drift
  let driftScore: number | null = null;
  let driftDetails: Record<string, number> | null = null;
  let flagged = false;
  let flagReason: string | null = null;

  if (session.personaId) {
    const persona = await db.query.personas.findFirst({
      where: eq(personas.id, session.personaId),
    });

    if (persona && persona.dimensions) {
      // Calculate drift from target persona
      const driftResult = calculateDrift(scores, persona.dimensions as PersonalityScores);
      driftScore = driftResult.overall;
      driftDetails = driftResult.perDimension;

      // Check if any dimensions exceed tolerance
      const exceeding = getDimensionsExceedingTolerance(
        driftResult,
        persona.tolerances
      );

      if (exceeding.length > 0) {
        flagged = true;
        flagReason = buildFlagReason(exceeding);

        // Create alert(s)
        await checkAndCreateAlerts(
          { ...session, personalityScores: scores } as typeof sessions.$inferSelect,
          persona,
          driftResult
        );
      }
    }
  }

  // Update session with analysis results
  await db
    .update(sessions)
    .set({
      personalityScores: scores,
      driftScore,
      driftDetails,
      flagged,
      flagReason,
    })
    .where(eq(sessions.id, session.id));
}

// ============================================================================
// Analyze Text Job Processors
// ============================================================================

/**
 * Process a single text analysis job.
 * Stores result in Redis with 1 hour TTL.
 */
async function processAnalyzeTextJob(data: AnalyzeTextJobData): Promise<{ status: string; analysisId: string }> {
  const { analysisId, text, includeDetails } = data;
  const redis = getRedis();

  try {
    // Run analysis
    const analysis = await analyzePersonalityDetailed(text);

    // Build result
    const result: Record<string, unknown> = {
      status: 'completed',
      scores: analysis.scores,
      confidence: analysis.confidence,
      method: analysis.method,
      textLength: analysis.textLength,
      analyzedAt: analysis.analyzedAt.toISOString(),
    };

    if (includeDetails) {
      result.dimensionConfidence = analysis.dimensionConfidence;
      result.signalBreakdown = analysis.signalBreakdown;
    }

    // Store result in Redis (1 hour TTL)
    await redis.setex(`analysis:${analysisId}`, 3600, JSON.stringify(result));

    return { status: 'completed', analysisId };
  } catch (error) {
    // Store error in Redis
    await redis.setex(`analysis:${analysisId}`, 3600, JSON.stringify({
      status: 'failed',
      error: error instanceof Error ? error.message : 'Analysis failed',
    }));
    throw error;
  }
}

/**
 * Process a batch text analysis job.
 * Stores results in Redis with 1 hour TTL.
 */
async function processAnalyzeBatchJob(data: AnalyzeBatchJobData): Promise<{ status: string; batchId: string }> {
  const { batchId, texts, includeDetails } = data;
  const redis = getRedis();

  try {
    // Process all texts in parallel
    const results = await Promise.all(
      texts.map(async ({ id, content }) => {
        try {
          const analysis = await analyzePersonalityDetailed(content);
          const result: Record<string, unknown> = {
            id,
            scores: analysis.scores,
            confidence: analysis.confidence,
            method: analysis.method,
            textLength: analysis.textLength,
          };
          if (includeDetails) {
            result.dimensionConfidence = analysis.dimensionConfidence;
          }
          return result;
        } catch (error) {
          return { id, error: error instanceof Error ? error.message : 'Analysis failed' };
        }
      })
    );

    const successCount = results.filter(r => !('error' in r)).length;
    const errorCount = results.filter(r => 'error' in r).length;

    // Store results in Redis (1 hour TTL)
    await redis.setex(`analyze-batch:${batchId}`, 3600, JSON.stringify({
      status: 'completed',
      results,
      summary: { total: texts.length, success: successCount, errors: errorCount },
      analyzedAt: new Date().toISOString(),
    }));

    return { status: 'completed', batchId };
  } catch (error) {
    await redis.setex(`analyze-batch:${batchId}`, 3600, JSON.stringify({
      status: 'failed',
      error: error instanceof Error ? error.message : 'Batch analysis failed',
    }));
    throw error;
  }
}

/**
 * Process a session analysis job (from gateway).
 */
async function processSessionJob(data: { sessionId: string }): Promise<{ status: string; sessionId?: string; reason?: string }> {
  const { sessionId } = data;

  // Fetch the session from database
  const session = await db.query.sessions.findFirst({
    where: eq(sessions.id, sessionId),
  });

  if (!session) {
    console.warn(`[Worker] Session ${sessionId} not found, skipping`);
    return { status: 'skipped', reason: 'not_found' };
  }

  // Skip if already processed
  if (session.personalityScores !== null) {
    console.log(`[Worker] Session ${sessionId} already processed, skipping`);
    return { status: 'skipped', reason: 'already_processed' };
  }

  // Process the session
  await processSession(session);
  console.log(`[Worker] Completed session ${sessionId}`);

  return { status: 'completed', sessionId };
}

// ============================================================================
// Worker
// ============================================================================

/**
 * Create and start the worker process.
 * This should be called from the worker entry point, NOT from the API server.
 * Handles multiple job types: analyze-session, analyze-text, analyze-batch
 */
export function createAnalysisWorker(concurrency: number = 5): Worker {
  console.log(`[Worker] Starting analysis worker with concurrency ${concurrency}`);

  const worker = new Worker(
    QUEUE_NAME,
    async (job: Job) => {
      console.log(`[Worker] Processing ${job.name} job ${job.id}`);

      switch (job.name) {
        case 'analyze-session':
          return await processSessionJob(job.data as { sessionId: string });
        case 'analyze-text':
          return await processAnalyzeTextJob(job.data as AnalyzeTextJobData);
        case 'analyze-batch':
          return await processAnalyzeBatchJob(job.data as AnalyzeBatchJobData);
        default:
          throw new Error(`Unknown job type: ${job.name}`);
      }
    },
    {
      connection: getRedisConnection(),
      concurrency,
      // Graceful shutdown settings
      limiter: {
        max: 100, // Max 100 jobs per minute to avoid rate limits
        duration: 60000,
      },
    }
  );

  // Event handlers for monitoring
  worker.on('completed', (job) => {
    console.log(`[Worker] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[Worker] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[Worker] Worker error:', err);
  });

  worker.on('stalled', (jobId) => {
    console.warn(`[Worker] Job ${jobId} stalled`);
  });

  return worker;
}

/**
 * Gracefully close the queue connection.
 */
export async function closeQueue(): Promise<void> {
  if (analysisQueue) {
    await analysisQueue.close();
    analysisQueue = null;
  }
}
