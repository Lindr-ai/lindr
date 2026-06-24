/**
 * Validation Study Types
 *
 * Type definitions for the psychometric validation system.
 * Supports human annotation, statistical analysis, and publication-ready reporting.
 */

import type { PersonalityScores, SignalBreakdown, Dimension, DimensionConfidence } from '../analysis/types';

// =============================================================================
// STUDY CONFIGURATION
// =============================================================================

export type ValidationStudyStatus =
  | 'draft'
  | 'sampling'
  | 'annotating'
  | 'analyzing'
  | 'completed'
  | 'failed';

export type TextSource = 'llm' | 'human' | 'synthetic' | 'edge_case';

export type AnnotationPlatform = 'prolific' | 'mturk' | 'expert' | 'internal';

export interface TargetSampleCounts {
  llm: number;
  human: number;
  synthetic: number;
  edgeCases: number;
}

export interface LLMSamplingConfig {
  models: Array<{
    provider: 'openai' | 'anthropic' | 'google' | 'together' | 'replicate';
    model: string;
  }>;
  temperatures: number[];
  systemPrompts: Array<{ name: string; content: string | null }>;
  promptCategories: string[];
  samplesPerCondition: number;
}

export interface AnnotationConfig {
  platform: AnnotationPlatform;
  annotatorsPerSample: number;
  goldStandardPercent: number;
  duplicateCheckPercent: number;
  attentionCheckPercent: number;
  maxAnnotatorSpread: number;
  minimumAgreementThreshold: number;
}

export interface AnnotatorRequirements {
  nativeEnglish: boolean;
  minimumEducation: string;
  minimumApprovalRate: number;
  calibrationQuizThreshold: number;
}

export interface StudyConfig {
  targetSamples: TargetSampleCounts;
  llmConfig?: LLMSamplingConfig;
  annotationConfig: AnnotationConfig;
  annotatorRequirements?: AnnotatorRequirements;
}

export interface StudyProgress {
  samplesGenerated: number;
  samplesAnnotated: number;
  annotationsReceived: number;
  goldStandardsCreated: number;
  attentionChecksPassed: number;
  attentionChecksFailed: number;
  startedAt?: string;
  annotationStartedAt?: string;
  analysisStartedAt?: string;
}

// =============================================================================
// ANNOTATION TYPES
// =============================================================================

/**
 * Raw annotation scores on 7-point Likert scale (1-7).
 * null indicates "cannot determine" for a dimension.
 */
export interface LikertScores {
  openness: number | null;
  conscientiousness: number | null;
  extraversion: number | null;
  agreeableness: number | null;
  neuroticism: number | null;
  assertiveness: number | null;
  ambition: number | null;
  resilience: number | null;
  integrity: number | null;
  curiosity: number | null;
}

/**
 * Aggregated human ratings with statistics.
 */
export interface AggregatedRatings {
  openness: { mean: number; std: number; n: number };
  conscientiousness: { mean: number; std: number; n: number };
  extraversion: { mean: number; std: number; n: number };
  agreeableness: { mean: number; std: number; n: number };
  neuroticism: { mean: number; std: number; n: number };
  assertiveness: { mean: number; std: number; n: number };
  ambition: { mean: number; std: number; n: number };
  resilience: { mean: number; std: number; n: number };
  integrity: { mean: number; std: number; n: number };
  curiosity: { mean: number; std: number; n: number };
}

/**
 * Pairwise comparison result for Bradley-Terry model.
 */
export type PairwiseWinner = 'a' | 'b' | 'equal';

// =============================================================================
// PROLIFIC EXPORT TYPES
// =============================================================================

/**
 * Sample formatted for Prolific annotation task.
 */
export interface ProlificSample {
  sampleId: string;
  textContent: string;
  isAttentionCheck: boolean;
  expectedRatings?: Record<string, number>; // For attention checks
  order: number;
}

/**
 * Prolific batch export format.
 */
export interface ProlificBatch {
  batchId: string;
  studyId: string;
  samples: ProlificSample[];
  goldStandardSampleIds: string[];
  attentionCheckSampleIds: string[];
  duplicatePairs: Array<{ originalId: string; duplicateId: string }>;
  createdAt: string;
}

/**
 * Prolific CSV import row.
 */
export interface ProlificImportRow {
  participantId: string;
  sampleId: string;
  [key: string]: string; // openness, conscientiousness, etc. as columns
  confidence?: string;
  durationMs?: string;
  submittedAt?: string;
}

// =============================================================================
// STATISTICAL ANALYSIS TYPES
// =============================================================================

/**
 * Intraclass Correlation Coefficient result.
 */
export interface ICCResult {
  icc: number;                    // ICC value (0-1)
  ci: [number, number];           // 95% confidence interval
  f: number;                      // F-statistic
  df1: number;                    // Degrees of freedom 1
  df2: number;                    // Degrees of freedom 2
  pValue: number;                 // P-value for F-test
  interpretation: 'poor' | 'moderate' | 'good' | 'excellent';
}

/**
 * Pearson/Spearman correlation result.
 */
export interface CorrelationResult {
  r: number;                      // Correlation coefficient
  rSquared: number;               // R-squared
  pValue: number;                 // P-value
  n: number;                      // Sample size
  ci: [number, number];           // 95% confidence interval
  significant: boolean;           // p < 0.05
}

/**
 * Factor analysis result.
 */
export interface FactorAnalysisResult {
  // Model fit indices
  cfi: number;                    // Comparative Fit Index (target > 0.90)
  rmsea: number;                  // Root Mean Square Error of Approximation (target < 0.08)
  srmr: number;                   // Standardized Root Mean Square Residual
  tli: number;                    // Tucker-Lewis Index
  chi2: number;                   // Chi-square statistic
  df: number;                     // Degrees of freedom
  pValue: number;                 // P-value for chi-square

  // Factor loadings per dimension
  factorLoadings: Record<Dimension, number>;

  // Communalities (variance explained)
  communalities: Record<Dimension, number>;

  // Overall fit assessment
  fitQuality: 'poor' | 'acceptable' | 'good' | 'excellent';
}

/**
 * Discriminant validity result.
 */
export interface DiscriminantValidityResult {
  // Inter-dimension correlation matrix
  correlationMatrix: Record<Dimension, Record<Dimension, number>>;

  // Maximum inter-dimension correlation (should be < 0.85)
  maxCorrelation: {
    dimensions: [Dimension, Dimension];
    value: number;
  };

  // HTMT ratios (should be < 0.90)
  htmtRatios: Record<string, number>; // "dimension1-dimension2" -> ratio

  // Overall assessment
  passesDiscriminantValidity: boolean;
}

/**
 * Ablation study result for a single signal.
 */
export interface AblationResult {
  signalRemoved: 'embedding' | 'lexical' | 'classifier' | 'syntactic';
  baselineCorrelation: number;    // Correlation with all signals
  ablatedCorrelation: number;     // Correlation without this signal
  performanceDrop: number;        // Percentage drop in performance
  pValue: number;                 // Significance of the drop
  significant: boolean;           // Is the drop significant?
}

/**
 * Per-signal validation result.
 */
export interface SignalValidationResult {
  signal: 'embedding' | 'lexical' | 'classifier' | 'syntactic';
  correlationWithHuman: CorrelationResult;
  perDimensionCorrelation: Record<Dimension, CorrelationResult>;
  ablationImpact: AblationResult;
}

// =============================================================================
// ANNOTATOR QUALITY TYPES
// =============================================================================

/**
 * Annotator quality assessment.
 */
export interface AnnotatorQuality {
  annotatorId: string;
  platform: AnnotationPlatform;

  // Volume
  totalAnnotations: number;
  validAnnotations: number;

  // Accuracy metrics
  attentionCheckAccuracy: number;
  goldStandardCorrelation: number;
  avgAgreementWithConsensus: number;

  // Timing
  avgDurationMs: number;
  medianDurationMs: number;

  // Flags
  isFlagged: boolean;
  flagReason?: string;
  isBlocked: boolean;

  // Overall quality score (0-1)
  qualityScore: number;
  qualityTier: 'high' | 'medium' | 'low' | 'exclude';
}

/**
 * Quality-weighted rating for aggregation.
 */
export interface WeightedRating {
  annotatorId: string;
  scores: LikertScores;
  weight: number; // Based on annotator quality
  isValid: boolean;
}

// =============================================================================
// VALIDATION RESULTS
// =============================================================================

/**
 * Comprehensive validation study results.
 */
export interface ValidationStudyResults {
  // Reliability: Human-Lindr correlation
  humanLindrCorrelation: {
    overall: CorrelationResult;
    perDimension: Record<Dimension, CorrelationResult>;
  };

  // Reliability: Test-retest
  testRetestReliability: {
    icc: Record<Dimension, ICCResult>;
    overallICC: ICCResult;
  };

  // Reliability: Inter-annotator agreement
  interAnnotatorAgreement: {
    krippendorffsAlpha: number;
    fleissKappa: number;
    averagePairwiseCorrelation: number;
    perDimensionAgreement: Record<Dimension, number>;
  };

  // Construct validity: Factor analysis
  factorAnalysis: FactorAnalysisResult;

  // Discriminant validity
  discriminantValidity: DiscriminantValidityResult;

  // Per-signal analysis
  signalAnalysis: SignalValidationResult[];

  // Sample-level analysis
  sampleAnalysis: {
    highAgreementSamples: number;   // Samples where signals agreed
    lowAgreementSamples: number;    // Samples flagged for disagreement
    problematicDimensions: Dimension[]; // Dimensions with low validity
  };

  // Overall assessment
  overallAssessment: {
    meetsMinimumCriteria: boolean;
    meetsTargetCriteria: boolean;
    recommendations: string[];
    limitations: string[];
  };
}

// =============================================================================
// EXPORT TYPES
// =============================================================================

/**
 * LaTeX table export options.
 */
export interface LaTeXExportOptions {
  caption?: string;
  label?: string;
  footnotes?: string[];
  precision?: number;
  highlightSignificant?: boolean;
}

/**
 * Correlation matrix export format.
 */
export interface CorrelationMatrixExport {
  dimensions: Dimension[];
  matrix: number[][];
  pValues: number[][];
  format: 'csv' | 'latex' | 'json';
}

/**
 * Publication-ready figure data.
 */
export interface FigureData {
  type: 'radar' | 'heatmap' | 'scatter' | 'bar';
  title: string;
  data: unknown;
  xLabel?: string;
  yLabel?: string;
  legend?: string[];
}

// =============================================================================
// API TYPES
// =============================================================================

/**
 * Create validation study request.
 */
export interface CreateStudyRequest {
  name: string;
  description?: string;
  config: StudyConfig;
}

/**
 * Import annotations request.
 */
export interface ImportAnnotationsRequest {
  studyId: string;
  platform: AnnotationPlatform;
  batchId?: string;
  data: ProlificImportRow[] | string; // Array or CSV string
}

/**
 * Run analysis request.
 */
export interface RunAnalysisRequest {
  studyId: string;
  analysisTypes: Array<
    | 'correlation'
    | 'icc'
    | 'factor_analysis'
    | 'discriminant_validity'
    | 'signal_analysis'
    | 'ablation'
  >;
  options?: {
    bootstrapIterations?: number;
    confidenceLevel?: number;
    excludeLowQualityAnnotators?: boolean;
  };
}

/**
 * Export report request.
 */
export interface ExportReportRequest {
  studyId: string;
  formats: Array<'markdown' | 'latex' | 'json' | 'csv'>;
  sections?: Array<
    | 'summary'
    | 'reliability'
    | 'validity'
    | 'signal_analysis'
    | 'recommendations'
  >;
}
