/**
 * BullMQ queue for chatbot analysis jobs.
 * Handles Puppeteer-based website chatbot analysis.
 */

import { Queue, Worker, Job } from 'bullmq';
import { db } from '@/db';
import { chatbotAnalyses } from '@/db/schema';
import { eq } from 'drizzle-orm';

const QUEUE_NAME = 'lindr-chatbot-analysis';

// Redis connection options from environment
function getRedisConnection() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error('REDIS_URL is required for BullMQ');
  }

  const url = new URL(redisUrl);
  return {
    host: url.hostname,
    port: parseInt(url.port) || 6379,
    password: url.password || undefined,
    username: url.username || undefined,
    tls: url.protocol === 'rediss:' ? {} : undefined,
  };
}

// Singleton queue instance
let chatbotQueue: Queue | null = null;

/**
 * Get or create the chatbot analysis queue.
 */
export function getChatbotQueue(): Queue {
  if (!chatbotQueue) {
    chatbotQueue = new Queue(QUEUE_NAME, {
      connection: getRedisConnection(),
      defaultJobOptions: {
        attempts: 2,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete: {
          count: 500,
          age: 24 * 60 * 60,
        },
        removeOnFail: {
          count: 1000,
        },
      },
    });
  }
  return chatbotQueue;
}

/**
 * Job data for chatbot analysis.
 */
export interface ChatbotJobData {
  analysisId: string;
  url: string;
  ipAddress: string;
}

/**
 * Enqueue a chatbot analysis job.
 */
export async function enqueueChatbotAnalysis(data: ChatbotJobData): Promise<string> {
  const queue = getChatbotQueue();
  const job = await queue.add('analyze-chatbot', data, {
    jobId: `chatbot:${data.analysisId}`,
  });
  return job.id ?? data.analysisId;
}

/**
 * Process a chatbot analysis job.
 * Loads the URL with Puppeteer, detects chat widget, interacts with it,
 * and analyzes the conversation.
 */
async function processChatbotJob(data: ChatbotJobData): Promise<{ status: string; analysisId: string }> {
  const { analysisId, url } = data;

  // Update status to analyzing
  await db
    .update(chatbotAnalyses)
    .set({ status: 'analyzing' })
    .where(eq(chatbotAnalyses.id, analysisId));

  try {
    // Import analyzer lazily to avoid loading Puppeteer in API process
    const { analyzeChatbot } = await import('@/lib/chatbot-analyzer');

    const result = await analyzeChatbot(url);

    // Update with results
    await db
      .update(chatbotAnalyses)
      .set({
        status: 'completed',
        widgetType: result.widgetType,
        conversationLog: result.conversationLog,
        scores: {
          openness: result.scores.openness,
          conscientiousness: result.scores.conscientiousness,
          extraversion: result.scores.extraversion,
          agreeableness: result.scores.agreeableness,
          neuroticism: result.scores.neuroticism,
          assertiveness: result.scores.assertiveness,
          ambition: result.scores.ambition,
          resilience: result.scores.resilience,
          integrity: result.scores.integrity,
          curiosity: result.scores.curiosity,
        },
        confidence: result.confidence,
        overallConfidence: result.overallConfidence,
        summary: result.summary,
        completedAt: new Date(),
      })
      .where(eq(chatbotAnalyses.id, analysisId));

    console.log(`[Chatbot Worker] Completed analysis ${analysisId}`);
    return { status: 'completed', analysisId };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Analysis failed';
    console.error(`[Chatbot Worker] Failed analysis ${analysisId}:`, errorMessage);

    await db
      .update(chatbotAnalyses)
      .set({
        status: 'failed',
        errorMessage,
        completedAt: new Date(),
      })
      .where(eq(chatbotAnalyses.id, analysisId));

    throw error;
  }
}

/**
 * Create the chatbot analysis worker.
 * Uses lower concurrency due to Puppeteer memory usage.
 */
export function createChatbotWorker(concurrency: number = 2): Worker {
  console.log(`[Chatbot Worker] Starting with concurrency ${concurrency}`);

  const worker = new Worker(
    QUEUE_NAME,
    async (job: Job) => {
      console.log(`[Chatbot Worker] Processing job ${job.id} for URL: ${job.data.url}`);
      return await processChatbotJob(job.data as ChatbotJobData);
    },
    {
      connection: getRedisConnection(),
      concurrency,
      limiter: {
        max: 10,
        duration: 60000,
      },
    }
  );

  worker.on('completed', (job) => {
    console.log(`[Chatbot Worker] Job ${job.id} completed`);
  });

  worker.on('failed', (job, err) => {
    console.error(`[Chatbot Worker] Job ${job?.id} failed:`, err.message);
  });

  worker.on('error', (err) => {
    console.error('[Chatbot Worker] Worker error:', err);
  });

  return worker;
}

/**
 * Close the queue connection.
 */
export async function closeChatbotQueue(): Promise<void> {
  if (chatbotQueue) {
    await chatbotQueue.close();
    chatbotQueue = null;
  }
}
