/**
 * Batch Evaluation Service
 *
 * Wraps the EnsemblePersonalityAnalyzer for batch processing of multiple samples.
 * Used for evaluating fine-tuned models against a persona.
 */

import {
  EnsemblePersonalityAnalyzer,
  type EvalContext,
  isValidContext,
  EVAL_CONTEXTS,
} from '../analysis/ensemble-analyzer';

// Re-export for API consumers
export type { EvalContext };
export { EVAL_CONTEXTS, isValidContext };
import { calculateDrift, getDimensionsExceedingTolerance, type DriftResult } from '../persona/drift';
import { toPercentScores } from '../persona/scale';
import type { PersonalityScores } from '../persona/analyzer';

/**
 * A single sample to evaluate
 */
export interface EvalSample {
  id: string;
  content: string;
  metadata?: Record<string, unknown>;
  messages?: Array<{ role: string; content: string }>;
}

/**
 * Result for a single sample
 */
export interface EvalSampleResult {
  sampleId: string;
  scores: PersonalityScores;
  confidence: Record<string, string>;
  overallConfidence: string;
  drift: number;
  driftDetails: Record<string, number>;
  flagged: boolean;
  flagReason?: string;
  warnings?: string[];
  wordCount?: number;
  error?: string;
}

/**
 * Aggregated results from a batch evaluation
 */
export interface BatchEvalResult {
  results: EvalSampleResult[];
  summary: {
    sampleCount: number;
    successCount: number;
    errorCount: number;
    avgScores: PersonalityScores;
    avgDrift: number;
    flaggedCount: number;
  };
}

/**
 * Options for batch evaluation
 */
export interface BatchEvalOptions {
  /** Target persona dimensions for drift calculation */
  targetDimensions: PersonalityScores;
  /** Tolerance thresholds for flagging */
  tolerances?: {
    global?: number;
    [key: string]: number | undefined;
  };
  /** Number of samples to process in parallel (default: 10) */
  concurrency?: number;
  /** Context for baseline normalization */
  context: EvalContext;
}

/**
 * Run batch evaluation on multiple samples.
 *
 * Processes samples in parallel batches and returns individual results
 * along with aggregated summary statistics.
 */
export async function runBatchEval(
  samples: EvalSample[],
  options: BatchEvalOptions
): Promise<BatchEvalResult> {
  const analyzer = new EnsemblePersonalityAnalyzer();
  const concurrency = options.concurrency ?? 10;

  const results: EvalSampleResult[] = [];

  // Process in batches for controlled concurrency
  for (let i = 0; i < samples.length; i += concurrency) {
    const batch = samples.slice(i, i + concurrency);

    const batchResults = await Promise.allSettled(
      batch.map(async (sample) => {
        try {
          const generationError = typeof sample.metadata?.generationError === 'string'
            ? sample.metadata?.generationError
            : undefined;

          if (!sample.content || sample.content.trim().length === 0) {
            return {
              sampleId: sample.id,
              scores: createNeutralScores(),
              confidence: {},
              overallConfidence: 'low',
              drift: 0,
              driftDetails: {},
              flagged: false,
              error: generationError ?? 'Empty content',
            };
          }

          // Analyze the response content with context normalization
          const analysis = await analyzer.analyze(sample.content, options.context);
          const scaledScores = toPercentScores(analysis.scores) as PersonalityScores;

          // Calculate drift from target persona
          const driftResult = calculateDrift(scaledScores, options.targetDimensions);

          // Check for tolerance violations
          const exceeding = getDimensionsExceedingTolerance(
            driftResult,
            options.tolerances ?? null
          );

          const flagged = exceeding.length > 0;
          const flagReason = flagged
            ? `Exceeded tolerance on: ${exceeding.map((e) => e.dimension).join(', ')}`
            : undefined;

          // Convert confidence to Record<string, string> (just the level)
          const confidenceStrings: Record<string, string> = {};
          for (const [dim, conf] of Object.entries(analysis.confidence)) {
            confidenceStrings[dim] = conf.level;
          }

          return {
            sampleId: sample.id,
            scores: scaledScores,
            confidence: confidenceStrings,
            overallConfidence: analysis.overallConfidence,
            drift: driftResult.overall,
            driftDetails: driftResult.perDimension as Record<string, number>,
            flagged,
            flagReason,
            warnings: analysis.warnings,
            wordCount: analysis.wordCount,
          };
        } catch (error) {
          return {
            sampleId: sample.id,
            scores: createNeutralScores(),
            confidence: {},
            overallConfidence: 'low',
            drift: 0,
            driftDetails: {},
            flagged: false,
            error: error instanceof Error ? error.message : 'Unknown error',
          };
        }
      })
    );

    // Collect results
    for (const result of batchResults) {
      if (result.status === 'fulfilled') {
        results.push(result.value);
      }
    }
  }

  // Calculate summary statistics
  const successResults = results.filter((r) => !r.error);
  const errorCount = results.filter((r) => r.error).length;

  const avgScores = calculateAverageScores(successResults.map((r) => r.scores));
  const avgDrift = successResults.length > 0
    ? successResults.reduce((sum, r) => sum + r.drift, 0) / successResults.length
    : 0;
  const flaggedCount = successResults.filter((r) => r.flagged).length;

  return {
    results,
    summary: {
      sampleCount: samples.length,
      successCount: successResults.length,
      errorCount,
      avgScores,
      avgDrift,
      flaggedCount,
    },
  };
}

/**
 * Calculate average scores across multiple result sets.
 */
function calculateAverageScores(scoresList: PersonalityScores[]): PersonalityScores {
  if (scoresList.length === 0) {
    return createNeutralScores();
  }

  const avg = (dim: keyof PersonalityScores) =>
    scoresList.reduce((acc, scores) => acc + (scores[dim] ?? 50), 0) / scoresList.length;

  return {
    openness: avg('openness'),
    conscientiousness: avg('conscientiousness'),
    extraversion: avg('extraversion'),
    agreeableness: avg('agreeableness'),
    neuroticism: avg('neuroticism'),
    assertiveness: avg('assertiveness'),
    ambition: avg('ambition'),
    resilience: avg('resilience'),
    integrity: avg('integrity'),
    curiosity: avg('curiosity'),
  };
}

/**
 * Create neutral scores (50 for all dimensions).
 */
function createNeutralScores(): PersonalityScores {
  return {
    openness: 50,
    conscientiousness: 50,
    extraversion: 50,
    agreeableness: 50,
    neuroticism: 50,
    assertiveness: 50,
    ambition: 50,
    resilience: 50,
    integrity: 50,
    curiosity: 50,
  };
}
