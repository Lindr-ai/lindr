/**
 * Fusion Layer for Multi-Signal Personality Analysis
 *
 * Combines scores from multiple signals using weighted soft voting.
 * Computes confidence based on signal agreement - when signals agree,
 * confidence is high; when they disagree, confidence is low.
 */

import {
  type PersonalityScores,
  type SignalResult,
  type SignalBreakdown,
  type Dimension,
  type DimensionConfidence,
  type ConfidenceLevel,
  DIMENSIONS,
  clamp01,
  std,
} from './types';

/**
 * Default fusion weights for each signal.
 * These are calibrated based on expected signal reliability.
 *
 * - Embedding: Captures semantic behavioral similarity
 * - Lexical: Psychometrically validated features
 * - Classifier: Learned patterns from training data
 * - Syntactic: Supporting structural patterns
 */
export const DEFAULT_WEIGHTS = {
  embedding: 0.35,  // Reduced to avoid embedding bias
  lexical: 0.30,
  classifier: 0.20, // Increased for trained model
  syntactic: 0.15,
} as const;

export type SignalName = keyof typeof DEFAULT_WEIGHTS;

/**
 * Fusion configuration.
 */
export interface FusionConfig {
  weights: Record<SignalName, number>;
  confidenceThresholds: {
    high: number;    // Agreement above this = high confidence
    medium: number;  // Agreement above this = medium confidence
  };
}

/**
 * Default fusion configuration.
 */
export const DEFAULT_FUSION_CONFIG: FusionConfig = {
  weights: DEFAULT_WEIGHTS,
  confidenceThresholds: {
    high: 0.75,   // Signals within 0.1 of each other
    medium: 0.5,  // Signals within 0.2 of each other
  },
};

/**
 * Fuse multiple signal results into a single personality score.
 *
 * Uses weighted averaging with confidence-adjusted weights:
 * - Higher confidence signals get more weight
 * - Lower confidence signals are downweighted
 */
export function fuseScores(
  signals: SignalBreakdown,
  config: FusionConfig = DEFAULT_FUSION_CONFIG
): PersonalityScores {
  const scores: Partial<PersonalityScores> = {};

  for (const dimension of DIMENSIONS) {
    // Get scores from each signal
    const embeddingScore = signals.embedding.scores[dimension];
    const lexicalScore = signals.lexical.scores[dimension];
    const classifierScore = signals.classifier.scores[dimension];
    const syntacticScore = signals.syntactic.scores[dimension];

    // Get confidence-adjusted weights
    const embeddingWeight = config.weights.embedding * signals.embedding.confidence;
    const lexicalWeight = config.weights.lexical * signals.lexical.confidence;
    const classifierWeight = config.weights.classifier * signals.classifier.confidence;
    const syntacticWeight = config.weights.syntactic * signals.syntactic.confidence;

    // Compute weighted sum
    const totalWeight = embeddingWeight + lexicalWeight + classifierWeight + syntacticWeight;

    if (totalWeight > 0) {
      const weightedSum =
        embeddingScore * embeddingWeight +
        lexicalScore * lexicalWeight +
        classifierScore * classifierWeight +
        syntacticScore * syntacticWeight;

      scores[dimension as keyof PersonalityScores] = clamp01(weightedSum / totalWeight);
    } else {
      // Fallback to simple average if all confidences are 0
      scores[dimension as keyof PersonalityScores] = clamp01(
        (embeddingScore + lexicalScore + classifierScore + syntacticScore) / 4
      );
    }
  }

  return scores as PersonalityScores;
}

/**
 * Compute confidence for each dimension based on signal agreement.
 *
 * When signals agree (low standard deviation), confidence is high.
 * When signals disagree (high standard deviation), confidence is low.
 */
export function computeDimensionConfidence(
  signals: SignalBreakdown,
  config: FusionConfig = DEFAULT_FUSION_CONFIG
): Record<Dimension, DimensionConfidence> {
  const result: Partial<Record<Dimension, DimensionConfidence>> = {};

  for (const dimension of DIMENSIONS) {
    // Get scores from each signal
    const signalScores = [
      signals.embedding.scores[dimension],
      signals.lexical.scores[dimension],
      signals.classifier.scores[dimension],
      signals.syntactic.scores[dimension],
    ];

    // Compute standard deviation as measure of disagreement
    const stdDev = std(signalScores);

    // Agreement score: low std = high agreement
    // Map std to agreement: std of 0 = 1.0 agreement, std of 0.5 = 0 agreement
    const agreementScore = clamp01(1 - stdDev * 2);

    // Factor in signal confidences
    const avgSignalConfidence =
      (signals.embedding.confidence +
        signals.lexical.confidence +
        signals.classifier.confidence +
        signals.syntactic.confidence) /
      4;

    // Combined confidence score
    const confidenceScore = clamp01(agreementScore * 0.7 + avgSignalConfidence * 0.3);

    // Map to confidence level
    let level: ConfidenceLevel;
    if (confidenceScore >= config.confidenceThresholds.high) {
      level = 'high';
    } else if (confidenceScore >= config.confidenceThresholds.medium) {
      level = 'medium';
    } else {
      level = 'low';
    }

    result[dimension] = {
      level,
      score: confidenceScore,
      signalAgreement: agreementScore,
    };
  }

  return result as Record<Dimension, DimensionConfidence>;
}

/**
 * Compute overall confidence level.
 * Based on the average of all dimension confidences.
 */
export function computeOverallConfidence(
  dimensionConfidence: Record<Dimension, DimensionConfidence>,
  config: FusionConfig = DEFAULT_FUSION_CONFIG
): ConfidenceLevel {
  const avgScore =
    DIMENSIONS.reduce((sum, dim) => sum + dimensionConfidence[dim].score, 0) /
    DIMENSIONS.length;

  if (avgScore >= config.confidenceThresholds.high) {
    return 'high';
  } else if (avgScore >= config.confidenceThresholds.medium) {
    return 'medium';
  } else {
    return 'low';
  }
}

/**
 * Get signal contribution breakdown for explainability.
 * Shows how much each signal contributed to the final score.
 */
export function getSignalContributions(
  signals: SignalBreakdown,
  dimension: Dimension,
  config: FusionConfig = DEFAULT_FUSION_CONFIG
): Record<SignalName, { score: number; weight: number; contribution: number }> {
  const weights = {
    embedding: config.weights.embedding * signals.embedding.confidence,
    lexical: config.weights.lexical * signals.lexical.confidence,
    classifier: config.weights.classifier * signals.classifier.confidence,
    syntactic: config.weights.syntactic * signals.syntactic.confidence,
  };

  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0);

  return {
    embedding: {
      score: signals.embedding.scores[dimension],
      weight: weights.embedding / totalWeight,
      contribution: (signals.embedding.scores[dimension] * weights.embedding) / totalWeight,
    },
    lexical: {
      score: signals.lexical.scores[dimension],
      weight: weights.lexical / totalWeight,
      contribution: (signals.lexical.scores[dimension] * weights.lexical) / totalWeight,
    },
    classifier: {
      score: signals.classifier.scores[dimension],
      weight: weights.classifier / totalWeight,
      contribution: (signals.classifier.scores[dimension] * weights.classifier) / totalWeight,
    },
    syntactic: {
      score: signals.syntactic.scores[dimension],
      weight: weights.syntactic / totalWeight,
      contribution: (signals.syntactic.scores[dimension] * weights.syntactic) / totalWeight,
    },
  };
}

/**
 * Identify dimensions where signals strongly disagree.
 * Useful for flagging potentially unreliable scores.
 */
export function getDisagreeingDimensions(
  signals: SignalBreakdown,
  threshold: number = 0.3
): Dimension[] {
  const disagreeing: Dimension[] = [];

  for (const dimension of DIMENSIONS) {
    const signalScores = [
      signals.embedding.scores[dimension],
      signals.lexical.scores[dimension],
      signals.classifier.scores[dimension],
      signals.syntactic.scores[dimension],
    ];

    const stdDev = std(signalScores);
    if (stdDev > threshold) {
      disagreeing.push(dimension);
    }
  }

  return disagreeing;
}

/**
 * Validate that all required signals are present.
 */
export function validateSignals(signals: Partial<SignalBreakdown>): signals is SignalBreakdown {
  return (
    signals.embedding !== undefined &&
    signals.lexical !== undefined &&
    signals.classifier !== undefined &&
    signals.syntactic !== undefined
  );
}
