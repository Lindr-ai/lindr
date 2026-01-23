// Types for the Validation workflow (Evals, Comparisons, Datasets, Checkpoints)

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
  status: "pending" | "running" | "completed" | "failed";
  sampleCount?: number;
  avgScores?: Record<string, number>;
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
  scores: Record<string, number>;
  confidence?: Record<string, number>;
  overallConfidence?: "high" | "medium" | "low";
  drift: number;
  driftDetails: Record<string, number>;
  flagged: boolean;
  flagReason?: string;
  createdAt: string;
}

export interface Comparison {
  id: string;
  orgId: string;
  name?: string;
  baselineEvalId: string;
  candidateEvalId: string;
  projectId?: string;
  diff: Record<string, DimensionDiff>;
  overallImprovement: number;
  recommendation: "ship" | "review" | "reject";
  createdAt: string;
}

export interface DimensionDiff {
  baselineAvg: number;
  candidateAvg: number;
  delta: number;
  deltaPercent: number;
  direction: "toward_target" | "away_from_target" | "neutral";
  significant: boolean;
}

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

export interface Checkpoint {
  id: string;
  orgId: string;
  name: string;
  modelBase: string;
  trainingMethod?: "lora" | "full" | "dpo" | "rlhf" | "other";
  trainingConfig?: Record<string, unknown>;
  projectId?: string;
  notes?: string;
  createdAt: string;
}

// API Response types
export interface EvalRunsResponse {
  evalRuns: EvalRun[];
}

export interface EvalRunResponse {
  evalRun: EvalRun;
  results?: EvalResult[];
}

export interface ComparisonsResponse {
  comparisons: Comparison[];
}

export interface ComparisonResponse {
  comparison: Comparison;
  baselineRun: EvalRun;
  candidateRun: EvalRun;
  summary: {
    improvedDimensions: string[];
    regressedDimensions: string[];
    unchangedDimensions: string[];
  };
}

export interface DatasetsResponse {
  datasets: Dataset[];
}

export interface DatasetResponse {
  dataset: Dataset;
}

export interface CheckpointsResponse {
  checkpoints: Checkpoint[];
}

export interface CheckpointResponse {
  checkpoint: Checkpoint;
  evalRuns?: EvalRun[];
}

// Form input types
export interface BatchEvalInput {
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
    generationConcurrency?: number;
  };
}

export interface CreateComparisonInput {
  name?: string;
  baselineEvalId: string;
  candidateEvalId: string;
  projectId?: string;
}

export interface CreateDatasetInput {
  name: string;
  description?: string;
  projectId?: string;
  prompts: DatasetPrompt[];
}

export interface CreateCheckpointInput {
  name: string;
  modelBase: string;
  trainingMethod?: "lora" | "full" | "dpo" | "rlhf" | "other";
  trainingConfig?: Record<string, unknown>;
  projectId?: string;
  notes?: string;
}
