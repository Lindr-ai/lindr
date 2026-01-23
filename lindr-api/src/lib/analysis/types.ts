/**
 * Shared types for the multi-signal personality analysis ensemble.
 */

/**
 * The 10 personality dimensions (Big Five + 5 extended).
 */
export const DIMENSIONS = [
  'openness',
  'conscientiousness',
  'extraversion',
  'agreeableness',
  'neuroticism',
  'assertiveness',
  'ambition',
  'resilience',
  'integrity',
  'curiosity',
] as const;

export type Dimension = (typeof DIMENSIONS)[number];

/**
 * Personality scores for all 10 dimensions (0-1 scale).
 */
export interface PersonalityScores {
  openness: number;
  conscientiousness: number;
  extraversion: number;
  agreeableness: number;
  neuroticism: number;
  assertiveness: number;
  ambition: number;
  resilience: number;
  integrity: number;
  curiosity: number;
}

/**
 * Confidence levels for analysis results.
 */
export type ConfidenceLevel = 'high' | 'medium' | 'low';

/**
 * Per-dimension confidence based on signal agreement.
 */
export interface DimensionConfidence {
  level: ConfidenceLevel;
  score: number; // 0-1, higher = more confident
  signalAgreement: number; // 0-1, how much signals agreed
}

/**
 * Scores from a single signal.
 */
export interface SignalResult {
  scores: PersonalityScores;
  confidence: number; // Overall signal confidence
  metadata?: Record<string, unknown>;
}

/**
 * All signal results before fusion.
 */
export interface SignalBreakdown {
  embedding: SignalResult;
  lexical: SignalResult;
  classifier: SignalResult;
  syntactic: SignalResult;
}

/**
 * Extended analysis result with full signal breakdown.
 */
export interface EnsembleAnalysisResult {
  /** Fused personality scores */
  scores: PersonalityScores;

  /** Per-dimension confidence */
  confidence: Record<Dimension, DimensionConfidence>;

  /** Overall confidence level */
  overallConfidence: ConfidenceLevel;

  /** Individual signal scores for explainability */
  signalBreakdown: SignalBreakdown;

  /** Analysis method used */
  method: 'ensemble' | 'keyword-fallback';

  /** Text length analyzed */
  textLength: number;

  /** Word count */
  wordCount: number;

  /** Warnings about analysis quality (e.g., short text) */
  warnings: string[];

  /** Context used for normalization (if any) */
  context?: string;

  /** Timestamp */
  analyzedAt: Date;
}

/**
 * Reference embeddings for a persona's target behavior.
 */
export interface PersonaReferenceEmbeddings {
  [dimension: string]: {
    high: number[][]; // Embeddings of high-trait exemplar texts
    low: number[][];  // Embeddings of low-trait exemplar texts
  };
}

/**
 * Lexical feature profile extracted from text.
 */
export interface LexicalProfile {
  // Word-level metrics
  avgWordLength: number;
  uniqueWordRatio: number;
  wordCount: number;

  // Pronoun patterns (percentage of total words)
  firstPersonSingular: number;
  firstPersonPlural: number;
  secondPerson: number;
  thirdPerson: number;

  // Emotion markers
  positiveEmotion: number;
  negativeEmotion: number;
  anxietyWords: number;
  angerWords: number;

  // Cognitive markers
  certaintyWords: number;
  tentativeWords: number;
  discrepancyWords: number;
  insightWords: number;
  causationWords: number;

  // Social markers
  socialProcessWords: number;
  affiliationWords: number;
  achievementWords: number;

  // Communication markers
  assent: number;
  negate: number;
  questionMarks: number;
  exclamationMarks: number;
}

/**
 * Syntactic feature profile extracted from text.
 */
export interface SyntacticProfile {
  avgSentenceLength: number;
  sentenceCount: number;
  questionRatio: number;
  exclamationRatio: number;
  nounRatio: number;
  verbRatio: number;
  adjectiveRatio: number;
  adverbRatio: number;
  readabilityScore: number; // Flesch-Kincaid
}

/**
 * Drift detection result.
 */
export interface DriftResult {
  isDrifting: boolean;
  driftScore: number; // 0-1 scale, >1 = significantly drifting
  direction?: string; // Which dimensions are drifting
  embeddingDistance: number;
}

/**
 * Signal interface that all signals must implement.
 */
export interface Signal {
  name: string;
  analyze(text: string): Promise<SignalResult>;
}

/**
 * Create empty/neutral personality scores.
 */
export function createNeutralScores(): PersonalityScores {
  return {
    openness: 0.5,
    conscientiousness: 0.5,
    extraversion: 0.5,
    agreeableness: 0.5,
    neuroticism: 0.5,
    assertiveness: 0.5,
    ambition: 0.5,
    resilience: 0.5,
    integrity: 0.5,
    curiosity: 0.5,
  };
}

/**
 * Clamp a value between 0 and 1.
 */
export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Compute standard deviation of an array.
 */
export function std(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const squaredDiffs = values.map(v => Math.pow(v - mean, 2));
  return Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / values.length);
}

/**
 * Sigmoid function for normalizing scores.
 */
export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}
