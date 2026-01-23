/**
 * Worker entry point for processing analysis jobs.
 *
 * This runs as a separate process from the API server and handles:
 * - Personality analysis jobs from the BullMQ queue
 * - Chatbot analysis jobs (Puppeteer-based)
 *
 * Run with: npm run worker
 * Deploy on Railway as a separate service.
 */

import { createAnalysisWorker } from '@/lib/queue/bullmq-queue';
import { createChatbotWorker } from '@/lib/queue/chatbot-queue';

// Get concurrency from environment (default: 5 for analysis, 2 for chatbot)
const ANALYSIS_CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY ?? '5', 10);
const CHATBOT_CONCURRENCY = parseInt(process.env.CHATBOT_WORKER_CONCURRENCY ?? '2', 10);

console.log('[Worker] Starting Lindr Workers');
console.log(`[Worker] Environment: ${process.env.NODE_ENV ?? 'development'}`);
console.log(`[Worker] Analysis Concurrency: ${ANALYSIS_CONCURRENCY}`);
console.log(`[Worker] Chatbot Concurrency: ${CHATBOT_CONCURRENCY}`);

// Create and start the workers
const analysisWorker = createAnalysisWorker(ANALYSIS_CONCURRENCY);
const chatbotWorker = createChatbotWorker(CHATBOT_CONCURRENCY);

// Graceful shutdown handling
async function shutdown(signal: string) {
  console.log(`[Worker] Received ${signal}, shutting down gracefully...`);

  try {
    // Close both workers (waits for active jobs to complete)
    await Promise.all([
      analysisWorker.close(),
      chatbotWorker.close(),
    ]);
    console.log('[Worker] All workers closed successfully');
    process.exit(0);
  } catch (error) {
    console.error('[Worker] Error during shutdown:', error);
    process.exit(1);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Keep the process alive
console.log('[Worker] Workers are running and waiting for jobs...');
