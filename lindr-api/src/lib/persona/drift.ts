/**
 * Drift calculation between actual and target personality scores.
 */

import type { PersonalityScores } from './analyzer';

/**
 * Result of drift calculation
 */
export interface DriftResult {
  /** RMS drift across all dimensions (0-100) */
  overall: number;
  /** Absolute drift per dimension (0-100) */
  perDimension: Record<keyof PersonalityScores, number>;
}

/**
 * Dimension IDs for iteration
 */
const DIMENSION_KEYS: (keyof PersonalityScores)[] = [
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
];

/**
 * Calculate drift between actual detected scores and target persona scores.
 *
 * @param actual - Detected personality scores from the response
 * @param target - Target personality scores from the persona
 * @returns Overall RMS drift and per-dimension absolute differences
 */
export function calculateDrift(
  actual: PersonalityScores,
  target: PersonalityScores
): DriftResult {
  const perDimension = {} as Record<keyof PersonalityScores, number>;
  let sumOfSquares = 0;

  for (const key of DIMENSION_KEYS) {
    const actualValue = actual[key] ?? 50;
    const targetValue = target[key] ?? 50;

    // Absolute difference for this dimension
    const diff = Math.abs(actualValue - targetValue);
    perDimension[key] = diff;

    // Accumulate for RMS
    sumOfSquares += diff * diff;
  }

  // Root mean square of all dimension drifts
  const overall = Math.sqrt(sumOfSquares / DIMENSION_KEYS.length);

  return {
    overall,
    perDimension,
  };
}

/**
 * Get dimensions that exceed their tolerance thresholds.
 *
 * @param driftResult - Result from calculateDrift
 * @param tolerances - Tolerance settings from the persona
 * @returns Array of dimensions that exceed tolerance
 */
export function getDimensionsExceedingTolerance(
  driftResult: DriftResult,
  tolerances: {
    openness?: number;
    conscientiousness?: number;
    extraversion?: number;
    agreeableness?: number;
    neuroticism?: number;
    assertiveness?: number;
    ambition?: number;
    resilience?: number;
    integrity?: number;
    curiosity?: number;
    global?: number;
  } | null
): Array<{
  dimension: keyof PersonalityScores;
  drift: number;
  tolerance: number;
  exceedBy: number;
}> {
  const exceeding: Array<{
    dimension: keyof PersonalityScores;
    drift: number;
    tolerance: number;
    exceedBy: number;
  }> = [];

  const defaultTolerance = tolerances?.global ?? 15;

  for (const key of DIMENSION_KEYS) {
    const drift = driftResult.perDimension[key];
    const tolerance = tolerances?.[key] ?? defaultTolerance;

    if (drift > tolerance) {
      exceeding.push({
        dimension: key,
        drift,
        tolerance,
        exceedBy: drift - tolerance,
      });
    }
  }

  // Sort by how much they exceed (most severe first)
  return exceeding.sort((a, b) => b.exceedBy - a.exceedBy);
}

/**
 * Check if overall drift exceeds the global tolerance.
 */
export function isOverallDriftExceeded(
  overallDrift: number,
  tolerances: { global?: number } | null
): boolean {
  const globalTolerance = tolerances?.global ?? 15;
  return overallDrift > globalTolerance;
}

/**
 * Classify severity based on how much drift exceeds tolerance.
 * - 15% or less over tolerance: warning
 * - More than 15% over tolerance: critical
 */
export function classifySeverity(
  exceedBy: number
): 'info' | 'warning' | 'critical' {
  if (exceedBy <= 0) return 'info';
  if (exceedBy <= 15) return 'warning';
  return 'critical';
}

/**
 * Get the highest severity from a list of exceeded dimensions.
 */
export function getHighestSeverity(
  exceeding: Array<{ exceedBy: number }>
): 'info' | 'warning' | 'critical' {
  if (exceeding.length === 0) return 'info';

  const maxExceed = Math.max(...exceeding.map((e) => e.exceedBy));
  return classifySeverity(maxExceed);
}

/**
 * Format drift value as percentage string.
 */
export function formatDriftPercent(drift: number): string {
  return `${Math.round(drift)}%`;
}
