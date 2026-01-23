// Legacy Redis Streams exports (deprecated - keeping for backwards compatibility)
export {
  publishToAnalysisQueue,
  consumeFromAnalysisQueue,
  getQueueLength,
  getPendingCount,
  claimStaleMessages,
  trimStream,
} from './analysis-queue';

// BullMQ exports (preferred)
export {
  enqueueAnalysis,
  getQueueStats,
  getAnalysisQueue,
  createAnalysisWorker,
  closeQueue,
} from './bullmq-queue';
