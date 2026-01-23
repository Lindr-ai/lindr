/**
 * Comparison Calculator
 *
 * Calculates the difference between two evaluation runs and determines
 * whether the candidate (fine-tuned model) improved over the baseline.
 */

import type { PersonalityScores } from '../persona/analyzer';

/**
 * Per-dimension comparison data
 */
export interface DimensionDiff {
  baselineAvg: number;
  candidateAvg: number;
  delta: number;
  deltaPercent: number;
  direction: 'toward_target' | 'away_from_target' | 'neutral';
  significant: boolean;
}

/**
 * Full comparison result
 */
export interface ComparisonResult {
  diff: Record<string, DimensionDiff>;
  overallImprovement: number;
  recommendation: 'ship' | 'review' | 'reject';
  summary: {
    improvedDimensions: string[];
    regressedDimensions: string[];
    unchangedDimensions: string[];
  };
}

/**
 * Options for comparison calculation
 */
export interface ComparisonOptions {
  /** Target persona dimensions */
  targetDimensions: PersonalityScores;
  /** Threshold for considering a change significant (default: 5 points) */
  significanceThreshold?: number;
}

const DIMENSIONS = [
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

/**
 * Calculate comparison between baseline and candidate evaluation runs.
 *
 * Determines per-dimension changes and overall improvement toward the target persona.
 */
export function calculateComparison(
  baselineScores: PersonalityScores,
  candidateScores: PersonalityScores,
  options: ComparisonOptions
): ComparisonResult {
  const { targetDimensions, significanceThreshold = 5 } = options;

  const diff: Record<string, DimensionDiff> = {};
  const improvedDimensions: string[] = [];
  const regressedDimensions: string[] = [];
  const unchangedDimensions: string[] = [];

  let totalBaselineDistance = 0;
  let totalCandidateDistance = 0;

  for (const dim of DIMENSIONS) {
    const baselineAvg = baselineScores[dim] ?? 50;
    const candidateAvg = candidateScores[dim] ?? 50;
    const target = targetDimensions[dim] ?? 50;

    const delta = candidateAvg - baselineAvg;
    const deltaPercent = baselineAvg !== 0 ? (delta / baselineAvg) * 100 : 0;

    // Calculate distance to target
    const baselineDistance = Math.abs(baselineAvg - target);
    const candidateDistance = Math.abs(candidateAvg - target);

    totalBaselineDistance += baselineDistance;
    totalCandidateDistance += candidateDistance;

    // Determine direction
    let direction: 'toward_target' | 'away_from_target' | 'neutral';
    if (candidateDistance < baselineDistance - significanceThreshold) {
      direction = 'toward_target';
      improvedDimensions.push(dim);
    } else if (candidateDistance > baselineDistance + significanceThreshold) {
      direction = 'away_from_target';
      regressedDimensions.push(dim);
    } else {
      direction = 'neutral';
      unchangedDimensions.push(dim);
    }

    // Determine significance
    const significant = Math.abs(delta) >= significanceThreshold;

    diff[dim] = {
      baselineAvg,
      candidateAvg,
      delta,
      deltaPercent,
      direction,
      significant,
    };
  }

  // Calculate overall improvement (% reduction in distance to target)
  const overallImprovement = totalBaselineDistance > 0
    ? ((totalBaselineDistance - totalCandidateDistance) / totalBaselineDistance) * 100
    : 0;

  // Determine recommendation
  const recommendation = determineRecommendation(
    overallImprovement,
    improvedDimensions.length,
    regressedDimensions.length,
    DIMENSIONS.length
  );

  return {
    diff,
    overallImprovement,
    recommendation,
    summary: {
      improvedDimensions,
      regressedDimensions,
      unchangedDimensions,
    },
  };
}

/**
 * Determine ship/review/reject recommendation based on comparison metrics.
 */
function determineRecommendation(
  overallImprovement: number,
  improvedCount: number,
  regressedCount: number,
  totalDimensions: number
): 'ship' | 'review' | 'reject' {
  // If overall improvement is negative (regression), recommend reject
  if (overallImprovement < -5) {
    return 'reject';
  }

  // If more than 3 dimensions regressed, recommend reject
  if (regressedCount > 3) {
    return 'reject';
  }

  // If significant improvement (>10%) with minimal regressions, ship
  if (overallImprovement > 10 && regressedCount <= 1) {
    return 'ship';
  }

  // If good improvement (>5%) with few regressions, ship
  if (overallImprovement > 5 && regressedCount <= 2) {
    return 'ship';
  }

  // If positive improvement but some trade-offs, review
  if (overallImprovement > 0) {
    return 'review';
  }

  // Mixed results or no improvement, review
  if (improvedCount >= regressedCount) {
    return 'review';
  }

  // More regressions than improvements
  return 'reject';
}

/**
 * Format comparison result as a human-readable summary.
 */
export function formatComparisonSummary(result: ComparisonResult): string {
  const lines: string[] = [];

  lines.push(`Overall Improvement: ${result.overallImprovement.toFixed(1)}%`);
  lines.push(`Recommendation: ${result.recommendation.toUpperCase()}`);
  lines.push('');

  if (result.summary.improvedDimensions.length > 0) {
    lines.push(`Improved (${result.summary.improvedDimensions.length}): ${result.summary.improvedDimensions.join(', ')}`);
  }

  if (result.summary.regressedDimensions.length > 0) {
    lines.push(`Regressed (${result.summary.regressedDimensions.length}): ${result.summary.regressedDimensions.join(', ')}`);
  }

  if (result.summary.unchangedDimensions.length > 0) {
    lines.push(`Unchanged (${result.summary.unchangedDimensions.length}): ${result.summary.unchangedDimensions.join(', ')}`);
  }

  return lines.join('\n');
}
