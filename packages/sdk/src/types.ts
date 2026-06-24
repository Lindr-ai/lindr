/**
 * Lindr SDK Types
 */

// Client configuration
export interface LindrConfig {
  /** API key for authentication */
  apiKey?: string;
  /** Base URL of the Lindr API (default: https://api.lindr.dev) */
  baseUrl?: string;
  /** Request timeout in milliseconds (default: 30000) */
  timeout?: number;
  /** Custom fetch implementation */
  fetch?: typeof fetch;
}

// Personality dimensions
export type PersonalityDimension =
  | 'openness'
  | 'conscientiousness'
  | 'extraversion'
  | 'agreeableness'
  | 'neuroticism'
  | 'assertiveness'
  | 'ambition'
  | 'resilience'
  | 'integrity'
  | 'curiosity';

export type PersonalityScores = Record<PersonalityDimension, number>;
export type PersonalityConfidence = Record<PersonalityDimension, number>;

// Analysis types
export interface AnalyzeOptions {
  /** ID of persona to compare against */
  personaId?: string;
  /** Additional metadata to attach */
  metadata?: Record<string, unknown>;
  /** Monitor ID for tracking */
  monitorId?: string;
}

export interface AnalysisResult {
  id: string;
  text: string;
  scores: PersonalityScores;
  confidence: PersonalityConfidence;
  overallConfidence: 'high' | 'medium' | 'low';
  drift?: number;
  driftDetails?: Record<string, number>;
  flagged: boolean;
  flagReason?: string;
  createdAt: string;
}

export interface BatchAnalysisResult {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  results?: AnalysisResult[];
  totalCount: number;
  completedCount: number;
  errorMessage?: string;
}

// Persona types
export interface Persona {
  id: string;
  orgId: string;
  name: string;
  description?: string;
  targetScores: PersonalityScores;
  tolerances: Partial<PersonalityScores>;
  projectId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePersonaInput {
  name: string;
  description?: string;
  targetScores: PersonalityScores;
  tolerances?: Partial<PersonalityScores>;
  projectId?: string;
}

export interface UpdatePersonaInput {
  name?: string;
  description?: string;
  targetScores?: PersonalityScores;
  tolerances?: Partial<PersonalityScores>;
}

// Monitor types
export interface Monitor {
  id: string;
  orgId: string;
  name: string;
  personaId: string;
  personaName?: string;
  endpoint?: string;
  provider?: string;
  status: 'active' | 'paused' | 'error';
  alertsEnabled: boolean;
  alertChannels: string[];
  sessionCount: number;
  avgDrift?: number;
  lastSessionAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateMonitorInput {
  name: string;
  personaId: string;
  endpoint?: string;
  provider?: string;
  alertsEnabled?: boolean;
  alertChannels?: string[];
  projectId?: string;
}

export interface UpdateMonitorInput {
  name?: string;
  personaId?: string;
  status?: 'active' | 'paused';
  alertsEnabled?: boolean;
  alertChannels?: string[];
}

// Evaluation types
export interface EvalRun {
  id: string;
  orgId: string;
  name: string;
  personaId: string;
  personaName?: string;
  datasetId?: string;
  checkpointId?: string;
  projectId?: string;
  modelName?: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  sampleCount?: number;
  avgScores?: PersonalityScores;
  avgDrift?: number;
  flaggedCount?: number;
  errorMessage?: string;
  createdAt: string;
  completedAt?: string;
}

export interface EvalResult {
  id: string;
  evalRunId: string;
  sampleId: string;
  inputPrompt?: {
    messages: Array<{ role: string; content: string }>;
  };
  responseContent?: string;
  scores: PersonalityScores;
  confidence?: PersonalityConfidence;
  overallConfidence?: 'high' | 'medium' | 'low';
  drift: number;
  driftDetails: Record<string, number>;
  flagged: boolean;
  flagReason?: string;
  createdAt: string;
}

export interface CreateEvalInput {
  name: string;
  personaId: string;
  datasetId?: string;
  checkpointId?: string;
  projectId?: string;
  modelName?: string;
  monitorId?: string;
  samples?: Array<{
    id: string;
    content: string;
    messages?: Array<{ role: string; content: string }>;
    metadata?: Record<string, unknown>;
  }>;
  options?: {
    concurrency?: number;
  };
}

// Dataset types
export interface Dataset {
  id: string;
  orgId: string;
  name: string;
  description?: string;
  projectId?: string;
  promptCount: number;
  prompts?: DatasetPrompt[];
  createdAt: string;
  updatedAt: string;
}

export interface DatasetPrompt {
  id: string;
  messages: Array<{ role: string; content: string }>;
  category?: string;
}

export interface CreateDatasetInput {
  name: string;
  description?: string;
  projectId?: string;
  prompts: DatasetPrompt[];
}

// Checkpoint types
export interface Checkpoint {
  id: string;
  orgId: string;
  name: string;
  modelBase: string;
  trainingMethod?: 'lora' | 'full' | 'dpo' | 'rlhf' | 'other';
  trainingConfig?: Record<string, unknown>;
  projectId?: string;
  notes?: string;
  createdAt: string;
}

export interface CreateCheckpointInput {
  name: string;
  modelBase: string;
  trainingMethod?: 'lora' | 'full' | 'dpo' | 'rlhf' | 'other';
  trainingConfig?: Record<string, unknown>;
  projectId?: string;
  notes?: string;
}

// Comparison types
export interface Comparison {
  id: string;
  orgId: string;
  name?: string;
  baselineEvalId: string;
  candidateEvalId: string;
  projectId?: string;
  diff: Record<string, DimensionDiff>;
  overallImprovement: number;
  recommendation: 'ship' | 'review' | 'reject';
  createdAt: string;
}

export interface DimensionDiff {
  baselineAvg: number;
  candidateAvg: number;
  delta: number;
  deltaPercent: number;
  direction: 'toward_target' | 'away_from_target' | 'neutral';
  significant: boolean;
}

export interface CreateComparisonInput {
  name?: string;
  baselineEvalId: string;
  candidateEvalId: string;
  projectId?: string;
}

// Alert types
export interface Alert {
  id: string;
  orgId: string;
  monitorId: string;
  monitorName?: string;
  sessionId?: string;
  type: 'drift' | 'anomaly' | 'threshold';
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  details?: Record<string, unknown>;
  acknowledged: boolean;
  acknowledgedAt?: string;
  acknowledgedBy?: string;
  createdAt: string;
}

// Session types
export interface Session {
  id: string;
  orgId: string;
  monitorId: string;
  monitorName?: string;
  provider?: string;
  model?: string;
  inputMessages?: Array<{ role: string; content: string }>;
  responseContent?: string;
  scores: PersonalityScores;
  confidence?: PersonalityConfidence;
  drift?: number;
  driftDetails?: Record<string, number>;
  flagged: boolean;
  flagReason?: string;
  latencyMs?: number;
  tokenCount?: number;
  createdAt: string;
}

// API Key types
export interface ApiKey {
  id: string;
  orgId: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  lastUsedAt?: string;
  expiresAt?: string;
  createdAt: string;
}

export interface CreateApiKeyInput {
  name: string;
  scopes?: string[];
  expiresAt?: string;
}

export interface CreateApiKeyResponse {
  apiKey: ApiKey;
  key: string; // Full key, only shown once
}

// Pagination
export interface PaginationParams {
  limit?: number;
  offset?: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

// Gateway types
export interface GatewayConfig {
  /** OpenAI API key for proxied requests */
  openaiApiKey?: string;
  /** Anthropic API key for proxied requests */
  anthropicApiKey?: string;
  /** Monitor ID for automatic tracking */
  monitorId?: string;
  /** Persona ID for drift calculation */
  personaId?: string;
}
