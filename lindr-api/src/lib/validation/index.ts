/**
 * Validation Study Module
 *
 * Comprehensive psychometric validation infrastructure for the Lindr
 * personality measurement system.
 *
 * @module validation
 */

// =============================================================================
// TYPES
// =============================================================================
export type {
  // Study configuration
  ValidationStudyStatus,
  TextSource,
  AnnotationPlatform,
  TargetSampleCounts,
  LLMSamplingConfig,
  AnnotationConfig,
  AnnotatorRequirements,
  StudyConfig,
  StudyProgress,

  // Annotation types
  LikertScores,
  AggregatedRatings,
  PairwiseWinner,

  // Prolific export/import
  ProlificSample,
  ProlificBatch,
  ProlificImportRow,

  // Statistical analysis
  ICCResult,
  CorrelationResult,
  FactorAnalysisResult,
  DiscriminantValidityResult,
  AblationResult,
  SignalValidationResult,

  // Annotator quality
  AnnotatorQuality,
  WeightedRating,

  // Results
  ValidationStudyResults,

  // Export types
  LaTeXExportOptions,
  CorrelationMatrixExport,
  FigureData,

  // API types
  CreateStudyRequest,
  ImportAnnotationsRequest,
  RunAnalysisRequest,
  ExportReportRequest,
} from './types';

// =============================================================================
// ANNOTATION EXPORT
// =============================================================================
export {
  generateProlificBatch,
  exportBatchToCSV,
  exportBatchMetadata,
  generateGoldStandardSamples,
  generateCalibrationQuiz,
  generateAnnotationInstructions,
} from './annotation-export';

// =============================================================================
// ANNOTATION IMPORT
// =============================================================================
export {
  importProlificAnnotations,
  aggregateSampleRatings,
  aggregateStudyRatings,
  updateAnnotatorQualityMetrics,
  getStudyAnnotatorQuality,
} from './annotation-import';

export type {
  ImportResult,
  AggregationResult,
} from './annotation-import';

// =============================================================================
// STATISTICAL ANALYSIS
// =============================================================================
export {
  // ICC
  computeICC,
  computeDimensionICC,

  // Correlation
  computeCorrelation,
  computeSpearmanCorrelation,
  computeLindrHumanCorrelation,

  // Factor analysis
  computeCorrelationMatrix,
  extractScoresMatrix,
  approximateFactorAnalysis,

  // Discriminant validity
  assessDiscriminantValidity,

  // Ablation
  runAblationStudy,
  computeSignalCorrelations,

  // Inter-annotator agreement
  computeKrippendorffsAlpha,
  computeFleissKappa,
} from './statistics';

// =============================================================================
// EXPERIMENT RUNNER
// =============================================================================
export {
  runValidationSampling,
  importHumanText,
  reanalyzeWithLindr,
} from './experiment-runner';

export type {
  SamplingProgress,
  SamplingCallbacks,
  SamplingResult,
} from './experiment-runner';

// =============================================================================
// REPORT GENERATION
// =============================================================================
export {
  generateValidationResults,
  generateMarkdownReport,
  generateConvergentValidityTable,
  generateICCTable,
  generateCorrelationMatrixLatex,
  exportCorrelationMatrixCSV,
  exportSampleDataCSV,
  exportResultsJSON,
} from './report';
