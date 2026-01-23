/**
 * Ensemble Personality Analyzer
 *
 * Orchestrates multi-signal personality analysis by:
 * 1. Running all signals in parallel
 * 2. Fusing results with weighted voting
 * 3. Computing confidence from signal agreement
 * 4. Providing explainable breakdowns
 *
 * This is the main entry point for production personality analysis.
 */

import { embeddingSignal, EmbeddingSignal } from './embedding-signal';
import { lexicalSignal, LexicalSignal } from './lexical-signal';
import { syntacticSignal, SyntacticSignal } from './syntactic-signal';
import { classifierSignal, ClassifierSignal } from './classifier-signal';
import {
  fuseScores,
  computeDimensionConfidence,
  computeOverallConfidence,
  getDisagreeingDimensions,
  DEFAULT_FUSION_CONFIG,
  type FusionConfig,
} from './fusion';
import {
  type PersonalityScores,
  type SignalBreakdown,
  type SignalResult,
  type EnsembleAnalysisResult,
  createNeutralScores,
} from './types';
import {
  type EvalContext,
  normalizeByContext,
  isValidContext,
} from './context-baselines';

// Re-export for consumers
export type { EnsembleAnalysisResult } from './types';
export type { EvalContext } from './context-baselines';
export { EVAL_CONTEXTS, CONTEXT_DESCRIPTIONS, isValidContext } from './context-baselines';

/**
 * Configuration for the ensemble analyzer.
 */
export interface EnsembleConfig {
  /**
   * Fusion configuration (weights, thresholds).
   */
  fusion: FusionConfig;

  /**
   * Minimum text length for analysis.
   * Shorter texts will still be analyzed but with reduced confidence.
   */
  minTextLength: number;

  /**
   * Enable parallel signal execution.
   * Set to false for debugging to run signals sequentially.
   */
  parallelExecution: boolean;

  /**
   * Log detailed signal outputs for debugging.
   */
  debug: boolean;
}

/**
 * Default ensemble configuration.
 */
export const DEFAULT_ENSEMBLE_CONFIG: EnsembleConfig = {
  fusion: DEFAULT_FUSION_CONFIG,
  minTextLength: 20,
  parallelExecution: true,
  debug: false,
};

/**
 * Ensemble Personality Analyzer class.
 *
 * Combines multiple independent signals to produce robust personality scores
 * with confidence metrics and explainability.
 */
export class EnsemblePersonalityAnalyzer {
  private embeddingSignal: EmbeddingSignal;
  private lexicalSignal: LexicalSignal;
  private syntacticSignal: SyntacticSignal;
  private classifierSignal: ClassifierSignal;
  private config: EnsembleConfig;

  constructor(config: Partial<EnsembleConfig> = {}) {
    this.config = { ...DEFAULT_ENSEMBLE_CONFIG, ...config };

    // Use singleton instances for efficiency
    this.embeddingSignal = embeddingSignal;
    this.lexicalSignal = lexicalSignal;
    this.syntacticSignal = syntacticSignal;
    this.classifierSignal = classifierSignal;
  }

  /**
   * Analyze text and return personality scores with confidence.
   *
   * @param text - Text to analyze
   * @param context - Optional context for baseline normalization
   */
  async analyze(text: string, context?: EvalContext): Promise<EnsembleAnalysisResult> {
    const warnings: string[] = [];

    // Handle empty or very short text
    if (!text || text.trim().length === 0) {
      return this.createEmptyResult('empty_text');
    }

    const trimmedText = text.trim();
    const textLength = trimmedText.length;
    const wordCount = trimmedText.split(/\s+/).filter(w => w.length > 0).length;

    // Generate warnings for short text
    if (wordCount < 20) {
      warnings.push('Very short text (<20 words). Results may be unreliable.');
    } else if (wordCount < 50) {
      warnings.push('Short text (<50 words). Results have reduced confidence.');
    }

    // Debug logging for short text
    if (textLength < this.config.minTextLength && this.config.debug) {
      console.warn(
        `[EnsembleAnalyzer] Short text (${textLength} chars, ${wordCount} words). Results may be less reliable.`
      );
    }

    // Run all signals
    let signalBreakdown: SignalBreakdown;

    if (this.config.parallelExecution) {
      // Run signals in parallel for performance
      const [embedding, lexical, classifier, syntactic] = await Promise.all([
        this.embeddingSignal.analyze(trimmedText),
        this.lexicalSignal.analyze(trimmedText),
        this.classifierSignal.analyze(trimmedText),
        this.syntacticSignal.analyze(trimmedText),
      ]);

      signalBreakdown = { embedding, lexical, classifier, syntactic };
    } else {
      // Sequential execution for debugging
      const embedding = await this.embeddingSignal.analyze(trimmedText);
      const lexical = await this.lexicalSignal.analyze(trimmedText);
      const classifier = await this.classifierSignal.analyze(trimmedText);
      const syntactic = await this.syntacticSignal.analyze(trimmedText);

      signalBreakdown = { embedding, lexical, classifier, syntactic };
    }

    // Debug logging
    if (this.config.debug) {
      console.log('[EnsembleAnalyzer] Signal results:', {
        embedding: signalBreakdown.embedding,
        lexical: signalBreakdown.lexical,
        classifier: signalBreakdown.classifier,
        syntactic: signalBreakdown.syntactic,
      });
    }

    // Fuse signals
    let scores = fuseScores(signalBreakdown, this.config.fusion);

    // Apply context normalization if provided
    if (context && isValidContext(context)) {
      scores = normalizeByContext(scores, context);
      if (this.config.debug) {
        console.log(`[EnsembleAnalyzer] Applied ${context} context normalization`);
      }
    }

    // Compute confidence
    const confidence = computeDimensionConfidence(signalBreakdown, this.config.fusion);
    const overallConfidence = computeOverallConfidence(confidence, this.config.fusion);

    // Check for disagreeing dimensions
    const disagreeing = getDisagreeingDimensions(signalBreakdown);
    if (disagreeing.length > 0) {
      if (this.config.debug) {
        console.warn(
          `[EnsembleAnalyzer] Signals disagree on: ${disagreeing.join(', ')}`
        );
      }
      // Add warning for significant disagreement
      if (disagreeing.length >= 3) {
        warnings.push(`Signals disagree on ${disagreeing.length} dimensions. Confidence is lower.`);
      }
    }

    return {
      scores,
      confidence,
      overallConfidence,
      signalBreakdown,
      method: 'ensemble',
      textLength,
      wordCount,
      warnings,
      context,
      analyzedAt: new Date(),
    };
  }

  /**
   * Analyze text and return only the personality scores.
   * Simpler interface when confidence details aren't needed.
   */
  async analyzeSimple(text: string): Promise<PersonalityScores> {
    const result = await this.analyze(text);
    return result.scores;
  }

  /**
   * Create empty result for invalid input.
   */
  private createEmptyResult(reason: string): EnsembleAnalysisResult {
    const neutralScores = createNeutralScores();
    const neutralResult: SignalResult = {
      scores: neutralScores,
      confidence: 0,
      metadata: { reason },
    };

    return {
      scores: neutralScores,
      confidence: {
        openness: { level: 'low', score: 0, signalAgreement: 0 },
        conscientiousness: { level: 'low', score: 0, signalAgreement: 0 },
        extraversion: { level: 'low', score: 0, signalAgreement: 0 },
        agreeableness: { level: 'low', score: 0, signalAgreement: 0 },
        neuroticism: { level: 'low', score: 0, signalAgreement: 0 },
        assertiveness: { level: 'low', score: 0, signalAgreement: 0 },
        ambition: { level: 'low', score: 0, signalAgreement: 0 },
        resilience: { level: 'low', score: 0, signalAgreement: 0 },
        integrity: { level: 'low', score: 0, signalAgreement: 0 },
        curiosity: { level: 'low', score: 0, signalAgreement: 0 },
      },
      overallConfidence: 'low',
      signalBreakdown: {
        embedding: neutralResult,
        lexical: neutralResult,
        classifier: neutralResult,
        syntactic: neutralResult,
      },
      method: 'ensemble',
      textLength: 0,
      wordCount: 0,
      warnings: [reason === 'empty_text' ? 'Empty text provided. Unable to analyze.' : reason],
      analyzedAt: new Date(),
    };
  }

  /**
   * Update fusion configuration at runtime.
   */
  updateConfig(config: Partial<EnsembleConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration.
   */
  getConfig(): EnsembleConfig {
    return { ...this.config };
  }
}

/**
 * Export singleton instance for common use cases.
 */
export const ensembleAnalyzer = new EnsemblePersonalityAnalyzer();

/**
 * Convenience function for simple analysis.
 */
export async function analyzePersonalityEnsemble(
  text: string
): Promise<PersonalityScores> {
  return ensembleAnalyzer.analyzeSimple(text);
}

/**
 * Convenience function for detailed analysis.
 */
export async function analyzePersonalityDetailed(
  text: string
): Promise<EnsembleAnalysisResult> {
  return ensembleAnalyzer.analyze(text);
}
