/**
 * Multi-Signal Ensemble Personality Analysis
 *
 * This module provides production-grade personality analysis using a
 * multi-signal ensemble approach:
 *
 * - Signal 1: Embedding similarity (semantic behavioral distance)
 * - Signal 2: Lexical features (LIWC-style psychometric markers)
 * - Signal 3: Fine-tuned classifier (learned patterns from datasets)
 * - Signal 4: Syntactic complexity (structural language patterns)
 *
 * Signals are fused using weighted soft voting with confidence scoring
 * based on signal agreement.
 *
 * @module analysis
 */

// Main entry point
export {
  EnsemblePersonalityAnalyzer,
  ensembleAnalyzer,
  analyzePersonalityEnsemble,
  analyzePersonalityDetailed,
  type EnsembleConfig,
  DEFAULT_ENSEMBLE_CONFIG,
} from './ensemble-analyzer';

// Types
export {
  type PersonalityScores,
  type EnsembleAnalysisResult,
  type SignalResult,
  type SignalBreakdown,
  type Signal,
  type Dimension,
  type DimensionConfidence,
  type ConfidenceLevel,
  type LexicalProfile,
  type SyntacticProfile,
  DIMENSIONS,
  createNeutralScores,
  clamp01,
} from './types';

// Individual signals (for advanced use cases)
export { EmbeddingSignal, embeddingSignal, embed, embedBatch, scoreByEmbedding } from './embedding-signal';
export { LexicalSignal, lexicalSignal, extractLexicalFeatures, lexicalToPersonality } from './lexical-signal';
export { SyntacticSignal, syntacticSignal, extractSyntacticFeatures, syntacticToPersonality } from './syntactic-signal';
export { ClassifierSignal, classifierSignal } from './classifier-signal';

// Fusion layer
export {
  fuseScores,
  computeDimensionConfidence,
  computeOverallConfidence,
  getSignalContributions,
  getDisagreeingDimensions,
  validateSignals,
  type FusionConfig,
  type SignalName,
  DEFAULT_WEIGHTS,
  DEFAULT_FUSION_CONFIG,
} from './fusion';

// Reference embeddings
export { DEFAULT_REFERENCE_EXEMPLARS } from './reference-embeddings';

// Lexicons
export { LEXICONS, countMatches, isInCategory, type LexiconCategory } from './lexicons';
