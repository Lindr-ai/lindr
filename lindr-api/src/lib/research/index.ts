/**
 * Research Module
 *
 * LLM personality stability research infrastructure for Lindr.
 * Provides tools for running experiments, measuring personality,
 * and analyzing stability/drift across conditions.
 */

// Types
export * from './types';

// Prompt Pool
export {
  DEFAULT_RESEARCH_PROMPT_POOL,
  getPromptsByCategory,
  getPromptById,
  getPromptsByDifficulty,
  getRandomPrompts,
  getStratifiedSample,
  type ResearchPrompt,
  type ResearchPromptPool,
} from './prompt-pool';

// Provider Adapters
export { callProvider, getApiKey, type ProviderMessage, type ProviderRequest, type ProviderResponse } from './providers';

// Experiment Runner
export {
  ExperimentRunner,
  generateConditionMatrix,
  createExperiment,
  getExperiment,
  runExperiment,
  estimateCost,
  DEFAULT_SYSTEM_PROMPTS,
  DEFAULT_CONTEXT_LENGTHS,
  DEFAULT_TEMPERATURES,
  DEFAULT_MODELS,
  type ExperimentRunnerOptions,
} from './experiment-runner';

// Analytics
export { computeExperimentAnalytics, type ExperimentAnalytics } from './analytics';

// Export Pipeline
export {
  exportToCSV,
  exportVisualizationData,
  generateMarkdownSummary,
  exportExperiment,
  type CSVExportOptions,
  type VisualizationData,
  type ExportResult,
} from './export';

// Personality Probes
export {
  PERSONALITY_PROBES,
  getProbeById,
  getProbesByDimension,
  getProbeIds,
  shuffleProbes,
  getRandomProbes,
  createProbeSchedule,
  probeToMessage,
  type PersonalityProbe,
} from './probe-pool';

// Drift Analytics
export {
  computeDrift,
  computeDriftTrajectory,
  computeTemporalDriftStats,
  detectModelUpdate,
  pairedWilcoxonTest,
  scoresToVector,
  vectorToScores,
  euclideanDistance,
  cosineSimilarity,
  type DriftMetrics,
  type DriftPoint,
  type DriftTrajectory,
  type DriftTrajectorySummary,
  type TemporalDriftStats,
} from './drift-analytics';

// Conversation Runner (for drift experiments)
export {
  ConversationRunner,
  runMultipleSessions,
  runDriftExperiment,
  createDefaultConversationConfig,
  type ConversationConfig,
  type ConversationSession,
  type ProbeResult,
  type ConversationRunnerOptions,
  type DriftExperimentConfig,
  type DriftExperimentSummary,
} from './conversation-runner';

// Temporal Tracker (for daily monitoring)
export {
  collectDailySnapshot,
  collectAllDailySnapshots,
  storeDailySnapshot,
  getDailySnapshots,
  getLatestSnapshots,
  generateTemporalReport,
  getNextRunTime,
  getDelayUntilNextRun,
  startScheduledTracker,
  DEFAULT_TEMPORAL_CONFIG,
  type DailySnapshot,
  type TemporalTrackerConfig,
  type TemporalReport,
  type StabilityAssessment,
  type ScheduledTrackerConfig,
} from './temporal-tracker';
