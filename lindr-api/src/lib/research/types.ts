/**
 * Research Experiment Types
 *
 * Type definitions for the LLM personality research system.
 */

import type { PersonalityScores, SignalBreakdown, DimensionConfidence, ConfidenceLevel } from '../analysis/types';

// =============================================================================
// PROVIDER TYPES
// =============================================================================

export type ResearchProvider = 'openai' | 'anthropic' | 'google' | 'together' | 'replicate';

export interface ResearchModel {
  provider: ResearchProvider;
  model: string;
  displayName?: string;
  apiKeyEnvVar?: string;
}

// =============================================================================
// EXPERIMENT CONFIGURATION
// =============================================================================

export interface SystemPromptVariant {
  name: string;
  content: string | null; // null = no system prompt
}

export interface ContextLengthVariant {
  name: string;
  turns: number;
}

export interface ExperimentVariables {
  temperatures?: number[];
  systemPrompts?: SystemPromptVariant[];
  contextLengths?: ContextLengthVariant[];
  topP?: number[];
  maxTokens?: number;
}

export interface ExperimentConfig {
  models: ResearchModel[];
  variables: ExperimentVariables;
  samplesPerCondition: number;
  promptPoolId?: string;
  requestsPerMinute?: number;
  delayBetweenRequests?: number; // ms
}

export interface ExperimentProgress {
  totalSamples: number;
  completedSamples: number;
  failedSamples: number;
  currentCondition?: string;
  startedAt?: string;
  pausedAt?: string;
  estimatedCompletion?: string;
}

export interface ExperimentSummary {
  totalSamples: number;
  modelBreakdown: Record<string, number>;
  avgScoresByModel: Record<string, Record<string, number>>;
  varianceByVariable: Record<string, number>;
}

export type ExperimentStatus = 'draft' | 'running' | 'paused' | 'completed' | 'failed';

// =============================================================================
// SAMPLE TYPES
// =============================================================================

export interface SampleInput {
  experimentId: string;
  conditionKey: string;
  provider: ResearchProvider;
  model: string;
  systemPrompt: string | null;
  systemPromptName: string | null;
  temperature: number;
  topP?: number;
  maxTokens?: number;
  contextLength: number;
  contextLengthName: string | null;
  promptId: string;
  promptCategory: string;
  promptMessages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
}

export interface SampleResult {
  responseContent: string;
  personalityScores: PersonalityScores;
  confidence: Record<string, DimensionConfidence>;
  overallConfidence: ConfidenceLevel;
  signalBreakdown: SignalBreakdown;
  latencyMs: number;
  tokenCount?: number;
  inputTokens?: number;
  outputTokens?: number;
  wordCount: number;
  analysisWarnings: string[];
}

export interface SampleError {
  message: string;
  code?: string;
  retryable?: boolean;
}

// =============================================================================
// CONDITION MATRIX
// =============================================================================

export interface Condition {
  key: string;
  model: ResearchModel;
  temperature: number;
  topP?: number;
  systemPrompt: SystemPromptVariant;
  contextLength: ContextLengthVariant;
}

export interface ConditionMatrix {
  conditions: Condition[];
  totalConditions: number;
  samplesPerCondition: number;
  totalSamples: number;
}

// =============================================================================
// ANALYSIS TYPES
// =============================================================================

export interface ModelComparison {
  modelA: string;
  modelB: string;
  dimensions: Record<string, {
    avgA: number;
    avgB: number;
    delta: number;
    pValue?: number;
    significant: boolean;
  }>;
  cosineSimilarity: number;
}

export interface VarianceDecomposition {
  totalVariance: number;
  modelVariance: number;
  temperatureVariance: number;
  systemPromptVariance: number;
  contextLengthVariance: number;
  promptVariance: number;
  residualVariance: number;
}

export interface StabilityMetrics {
  intraConditionVariance: Record<string, number>; // per dimension
  interConditionVariance: Record<string, number>; // per dimension
  testRetestReliability: Record<string, number>; // ICC per dimension
}
