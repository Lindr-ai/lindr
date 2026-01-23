/**
 * Next.js Instrumentation - runs once when the server starts.
 *
 * NOTE: Analysis processing has been moved to a separate worker service
 * using BullMQ. The API server no longer runs background cron jobs.
 * See src/worker.ts for the worker entry point.
 */

export async function register() {
  // Only run on the server (not during build or in edge runtime)
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    console.log('[API] Lindr API server starting');
    // Analysis jobs are now processed by the separate worker service
    // Jobs are enqueued via BullMQ in src/lib/queue/bullmq-queue.ts
  }
}
