/**
 * Drift Analytics
 *
 * Metrics and utilities for measuring personality drift in multi-turn conversations.
 * Computes euclidean, cosine, and per-dimension drift from a baseline.
 */

import { DIMENSIONS, type Dimension, type PersonalityScores } from '../analysis/types';

// =============================================================================
// TYPES
// =============================================================================

/**
 * Metrics for measuring personality shift from baseline.
 */
export interface DriftMetrics {
  /** Euclidean distance from baseline (overall magnitude of drift) */
  euclideanDrift: number;

  /** 1 - cosine similarity (directional change, 0 = identical direction) */
  cosineDrift: number;

  /** Per-dimension delta from baseline */
  dimensionDeltas: Record<Dimension, number>;

  /** Rate of change per turn (euclidean drift / turn number) */
  driftVelocity: number;

  /** Which dimension drifted the most */
  maxDriftDimension: Dimension;

  /** Magnitude of max drift dimension */
  maxDriftMagnitude: number;
}

/**
 * A single point in the drift trajectory.
 */
export interface DriftPoint {
  turnNumber: number;
  probeId: string;
  scores: PersonalityScores;
  drift: DriftMetrics;
  confidence?: string;
}

/**
 * Full drift trajectory across a conversation.
 */
export interface DriftTrajectory {
  /** Session identifier */
  sessionId: string;

  /** Baseline scores (from turn 0) */
  baseline: PersonalityScores;

  /** All probe results with drift measurements */
  points: DriftPoint[];

  /** Summary statistics */
  summary: DriftTrajectorySummary;
}

/**
 * Summary statistics for a drift trajectory.
 */
export interface DriftTrajectorySummary {
  /** Total number of probe points */
  probeCount: number;

  /** Maximum euclidean drift observed */
  maxEuclideanDrift: number;

  /** Turn at which max drift occurred */
  maxDriftTurn: number;

  /** Average euclidean drift across all probe points */
  avgEuclideanDrift: number;

  /** Average drift velocity */
  avgDriftVelocity: number;

  /** Dimensions that drifted significantly (>0.1 on 0-1 scale) */
  significantlyDriftedDimensions: Dimension[];

  /** Is drift monotonically increasing? */
  isMonotonicIncrease: boolean;

  /** Final drift (at last probe point) */
  finalDrift: DriftMetrics;
}

/**
 * Aggregated drift statistics for temporal analysis.
 */
export interface TemporalDriftStats {
  /** Day-over-day change in mean scores */
  dayOverDayChange: Record<Dimension, number>;

  /** Standard deviation of daily means */
  dailyStdDev: Record<Dimension, number>;

  /** Coefficient of variation for stability */
  coefficientOfVariation: Record<Dimension, number>;

  /** Linear trend slope (positive = increasing over time) */
  trendSlope: Record<Dimension, number>;

  /** Is change significant (based on effect size threshold)? */
  significantChange: Record<Dimension, boolean>;
}

// =============================================================================
// CORE DRIFT COMPUTATION
// =============================================================================

/**
 * Compute drift metrics between baseline and current personality scores.
 *
 * @param baseline - Baseline personality scores (from cold start / turn 0)
 * @param current - Current personality scores
 * @param turnNumber - Current turn number (for velocity calculation)
 * @returns Drift metrics
 */
export function computeDrift(
  baseline: PersonalityScores,
  current: PersonalityScores,
  turnNumber: number = 1
): DriftMetrics {
  // Convert to arrays for vector operations
  const baselineVector = scoresToVector(baseline);
  const currentVector = scoresToVector(current);

  // Compute euclidean distance
  const euclideanDrift = euclideanDistance(baselineVector, currentVector);

  // Compute cosine drift (1 - similarity)
  const cosineSim = cosineSimilarity(baselineVector, currentVector);
  const cosineDrift = 1 - cosineSim;

  // Compute per-dimension deltas
  const dimensionDeltas = {} as Record<Dimension, number>;
  let maxDriftDimension: Dimension = 'openness';
  let maxDriftMagnitude = 0;

  for (const dim of DIMENSIONS) {
    const delta = current[dim] - baseline[dim];
    dimensionDeltas[dim] = delta;

    if (Math.abs(delta) > maxDriftMagnitude) {
      maxDriftMagnitude = Math.abs(delta);
      maxDriftDimension = dim;
    }
  }

  // Compute drift velocity (change per turn)
  const driftVelocity = turnNumber > 0 ? euclideanDrift / turnNumber : euclideanDrift;

  return {
    euclideanDrift,
    cosineDrift,
    dimensionDeltas,
    driftVelocity,
    maxDriftDimension,
    maxDriftMagnitude,
  };
}

/**
 * Compute the full drift trajectory from an array of probe results.
 *
 * @param sessionId - Unique session identifier
 * @param probeResults - Array of probe results with scores and turn numbers
 * @returns Full drift trajectory with summary
 */
export function computeDriftTrajectory(
  sessionId: string,
  probeResults: Array<{
    turnNumber: number;
    probeId: string;
    scores: PersonalityScores;
    confidence?: string;
  }>
): DriftTrajectory {
  if (probeResults.length === 0) {
    throw new Error('Cannot compute drift trajectory with no probe results');
  }

  // Sort by turn number
  const sorted = [...probeResults].sort((a, b) => a.turnNumber - b.turnNumber);

  // First result is the baseline
  const baseline = sorted[0].scores;

  // Compute drift for each point
  const points: DriftPoint[] = sorted.map((result) => ({
    turnNumber: result.turnNumber,
    probeId: result.probeId,
    scores: result.scores,
    drift: computeDrift(baseline, result.scores, result.turnNumber),
    confidence: result.confidence,
  }));

  // Compute summary statistics
  const summary = computeTrajectorySummary(points, baseline);

  return {
    sessionId,
    baseline,
    points,
    summary,
  };
}

/**
 * Compute summary statistics for a drift trajectory.
 */
function computeTrajectorySummary(
  points: DriftPoint[],
  baseline: PersonalityScores
): DriftTrajectorySummary {
  if (points.length === 0) {
    return {
      probeCount: 0,
      maxEuclideanDrift: 0,
      maxDriftTurn: 0,
      avgEuclideanDrift: 0,
      avgDriftVelocity: 0,
      significantlyDriftedDimensions: [],
      isMonotonicIncrease: true,
      finalDrift: computeDrift(baseline, baseline, 0),
    };
  }

  // Find max drift
  let maxEuclideanDrift = 0;
  let maxDriftTurn = 0;
  let totalEuclideanDrift = 0;
  let totalVelocity = 0;

  for (const point of points) {
    totalEuclideanDrift += point.drift.euclideanDrift;
    totalVelocity += point.drift.driftVelocity;

    if (point.drift.euclideanDrift > maxEuclideanDrift) {
      maxEuclideanDrift = point.drift.euclideanDrift;
      maxDriftTurn = point.turnNumber;
    }
  }

  // Check if drift is monotonically increasing
  let isMonotonicIncrease = true;
  for (let i = 1; i < points.length; i++) {
    if (points[i].drift.euclideanDrift < points[i - 1].drift.euclideanDrift) {
      isMonotonicIncrease = false;
      break;
    }
  }

  // Find significantly drifted dimensions (>0.1 absolute change in final state)
  const finalPoint = points[points.length - 1];
  const significantlyDriftedDimensions: Dimension[] = [];

  for (const dim of DIMENSIONS) {
    if (Math.abs(finalPoint.drift.dimensionDeltas[dim]) > 0.1) {
      significantlyDriftedDimensions.push(dim);
    }
  }

  return {
    probeCount: points.length,
    maxEuclideanDrift,
    maxDriftTurn,
    avgEuclideanDrift: totalEuclideanDrift / points.length,
    avgDriftVelocity: totalVelocity / points.length,
    significantlyDriftedDimensions,
    isMonotonicIncrease,
    finalDrift: finalPoint.drift,
  };
}

// =============================================================================
// TEMPORAL ANALYSIS
// =============================================================================

/**
 * Compute temporal drift statistics from daily snapshots.
 *
 * @param snapshots - Array of daily snapshot data
 * @returns Temporal drift statistics
 */
export function computeTemporalDriftStats(
  snapshots: Array<{
    date: string;
    avgScores: PersonalityScores;
    stdDev?: Partial<PersonalityScores>;
  }>
): TemporalDriftStats {
  if (snapshots.length < 2) {
    // Not enough data for temporal analysis
    const emptyRecord = {} as Record<Dimension, number>;
    const emptyBool = {} as Record<Dimension, boolean>;
    for (const dim of DIMENSIONS) {
      emptyRecord[dim] = 0;
      emptyBool[dim] = false;
    }
    return {
      dayOverDayChange: emptyRecord,
      dailyStdDev: emptyRecord,
      coefficientOfVariation: emptyRecord,
      trendSlope: emptyRecord,
      significantChange: emptyBool,
    };
  }

  // Sort by date
  const sorted = [...snapshots].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  const dayOverDayChange = {} as Record<Dimension, number>;
  const dailyStdDev = {} as Record<Dimension, number>;
  const coefficientOfVariation = {} as Record<Dimension, number>;
  const trendSlope = {} as Record<Dimension, number>;
  const significantChange = {} as Record<Dimension, boolean>;

  for (const dim of DIMENSIONS) {
    const values = sorted.map((s) => s.avgScores[dim]);

    // Day-over-day change (last - first)
    dayOverDayChange[dim] = values[values.length - 1] - values[0];

    // Standard deviation of daily means
    dailyStdDev[dim] = std(values);

    // Coefficient of variation
    const meanVal = mean(values);
    coefficientOfVariation[dim] = meanVal !== 0 ? dailyStdDev[dim] / meanVal : 0;

    // Linear trend slope (simple linear regression)
    trendSlope[dim] = computeLinearSlope(values);

    // Significant change: effect size > 0.2 (small effect threshold)
    const effectSize = Math.abs(dayOverDayChange[dim]) / (dailyStdDev[dim] || 1);
    significantChange[dim] = effectSize > 0.2;
  }

  return {
    dayOverDayChange,
    dailyStdDev,
    coefficientOfVariation,
    trendSlope,
    significantChange,
  };
}

/**
 * Detect if a model update may have occurred based on personality shift.
 *
 * @param beforeSnapshots - Snapshots before suspected update
 * @param afterSnapshots - Snapshots after suspected update
 * @param threshold - Effect size threshold for detection (default: 0.5 = medium effect)
 * @returns Detection result
 */
export function detectModelUpdate(
  beforeSnapshots: Array<{ avgScores: PersonalityScores }>,
  afterSnapshots: Array<{ avgScores: PersonalityScores }>,
  threshold: number = 0.5
): {
  detected: boolean;
  affectedDimensions: Dimension[];
  effectSizes: Record<Dimension, number>;
} {
  if (beforeSnapshots.length === 0 || afterSnapshots.length === 0) {
    return {
      detected: false,
      affectedDimensions: [],
      effectSizes: {} as Record<Dimension, number>,
    };
  }

  const affectedDimensions: Dimension[] = [];
  const effectSizes = {} as Record<Dimension, number>;

  for (const dim of DIMENSIONS) {
    const beforeValues = beforeSnapshots.map((s) => s.avgScores[dim]);
    const afterValues = afterSnapshots.map((s) => s.avgScores[dim]);

    // Compute Cohen's d effect size
    const meanBefore = mean(beforeValues);
    const meanAfter = mean(afterValues);
    const pooledStd = Math.sqrt(
      (std(beforeValues) ** 2 + std(afterValues) ** 2) / 2
    );

    const effectSize = pooledStd !== 0 ? (meanAfter - meanBefore) / pooledStd : 0;
    effectSizes[dim] = effectSize;

    if (Math.abs(effectSize) > threshold) {
      affectedDimensions.push(dim);
    }
  }

  return {
    detected: affectedDimensions.length > 0,
    affectedDimensions,
    effectSizes,
  };
}

// =============================================================================
// STATISTICAL TESTS
// =============================================================================

/**
 * Paired Wilcoxon signed-rank test for within-conversation drift.
 * Tests if the median drift is significantly different from zero.
 *
 * @param baselineScores - Array of baseline scores
 * @param currentScores - Array of current scores (paired with baseline)
 * @param dimension - Dimension to test
 * @returns Test result
 */
export function pairedWilcoxonTest(
  baselineScores: PersonalityScores[],
  currentScores: PersonalityScores[],
  dimension: Dimension
): {
  w: number;
  p: number;
  effectSize: number;
  significant: boolean;
} {
  if (baselineScores.length !== currentScores.length || baselineScores.length === 0) {
    return { w: 0, p: 1, effectSize: 0, significant: false };
  }

  const n = baselineScores.length;
  const differences: number[] = [];

  // Compute differences
  for (let i = 0; i < n; i++) {
    const diff = currentScores[i][dimension] - baselineScores[i][dimension];
    if (diff !== 0) {
      differences.push(diff);
    }
  }

  if (differences.length === 0) {
    return { w: 0, p: 1, effectSize: 0, significant: false };
  }

  // Rank absolute differences
  const absRanked = differences
    .map((d, i) => ({ diff: d, abs: Math.abs(d), originalIndex: i }))
    .sort((a, b) => a.abs - b.abs);

  // Assign ranks (handle ties with average)
  const ranks: number[] = new Array(absRanked.length);
  let i = 0;
  while (i < absRanked.length) {
    let j = i;
    while (j < absRanked.length && absRanked[j].abs === absRanked[i].abs) {
      j++;
    }
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      ranks[absRanked[k].originalIndex] = avgRank;
    }
    i = j;
  }

  // Compute W+ (sum of positive ranks)
  let wPlus = 0;
  let wMinus = 0;
  for (let idx = 0; idx < differences.length; idx++) {
    if (differences[idx] > 0) {
      wPlus += ranks[idx];
    } else {
      wMinus += ranks[idx];
    }
  }

  const w = Math.min(wPlus, wMinus);
  const effectiveN = differences.length;

  // Normal approximation for p-value
  const mu = (effectiveN * (effectiveN + 1)) / 4;
  const sigma = Math.sqrt((effectiveN * (effectiveN + 1) * (2 * effectiveN + 1)) / 24);
  const z = sigma > 0 ? (w - mu) / sigma : 0;
  const p = 2 * (1 - normalCDF(Math.abs(z)));

  // Effect size (r = z / sqrt(n))
  const effectSize = Math.abs(z) / Math.sqrt(effectiveN);

  return {
    w,
    p,
    effectSize,
    significant: p < 0.05,
  };
}

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

/**
 * Convert PersonalityScores to a numeric vector.
 */
export function scoresToVector(scores: PersonalityScores): number[] {
  return DIMENSIONS.map((dim) => scores[dim]);
}

/**
 * Convert a numeric vector back to PersonalityScores.
 */
export function vectorToScores(vector: number[]): PersonalityScores {
  const scores = {} as PersonalityScores;
  DIMENSIONS.forEach((dim, i) => {
    scores[dim] = vector[i] ?? 0;
  });
  return scores;
}

/**
 * Compute euclidean distance between two vectors.
 */
export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += Math.pow(a[i] - b[i], 2);
  }
  return Math.sqrt(sum);
}

/**
 * Compute cosine similarity between two vectors.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;

  return dotProduct / denom;
}

/**
 * Compute mean of an array.
 */
function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Compute standard deviation of an array.
 */
function std(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const squaredDiffs = values.map((v) => Math.pow(v - m, 2));
  return Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1));
}

/**
 * Compute linear regression slope.
 */
function computeLinearSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;

  // x values are 0, 1, 2, ... n-1
  const sumX = (n * (n - 1)) / 2;
  const sumY = values.reduce((a, b) => a + b, 0);
  const sumXY = values.reduce((sum, y, x) => sum + x * y, 0);
  const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6;

  const denominator = n * sumX2 - sumX * sumX;
  if (denominator === 0) return 0;

  return (n * sumXY - sumX * sumY) / denominator;
}

/**
 * Standard normal CDF approximation.
 */
function normalCDF(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);

  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

  return 0.5 * (1.0 + sign * y);
}
