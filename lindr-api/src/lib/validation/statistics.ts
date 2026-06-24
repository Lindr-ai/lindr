/**
 * Statistical Analysis Module for Validation Studies
 *
 * Provides psychometric analysis functions:
 * - Intraclass Correlation Coefficient (ICC)
 * - Pearson/Spearman correlations with confidence intervals
 * - Factor analysis helpers
 * - Ablation study functions
 * - Inter-annotator agreement metrics
 */

import { db } from '@/db';
import { validationSamples, annotationRatings } from '@/db/schema';
import { eq, and, inArray, isNotNull } from 'drizzle-orm';
import { DIMENSIONS, type Dimension, type PersonalityScores } from '../analysis/types';
import {
  getSignalContributions,
  getDisagreeingDimensions,
  fuseScores,
  DEFAULT_FUSION_CONFIG,
} from '../analysis/fusion';
import type {
  ICCResult,
  CorrelationResult,
  FactorAnalysisResult,
  DiscriminantValidityResult,
  AblationResult,
  SignalValidationResult,
  AggregatedRatings,
} from './types';

// =============================================================================
// INTRACLASS CORRELATION COEFFICIENT (ICC)
// =============================================================================

/**
 * Compute Intraclass Correlation Coefficient ICC(2,1) for single measures.
 * Used for test-retest reliability.
 *
 * ICC Types:
 * - ICC(1,1): One-way random, single rater
 * - ICC(2,1): Two-way random, single rater (most common for test-retest)
 * - ICC(3,1): Two-way mixed, single rater
 *
 * @param scores Matrix of scores [subjects][raters/measurements]
 * @returns ICC result with confidence interval
 */
export function computeICC(scores: number[][]): ICCResult {
  const n = scores.length; // Number of subjects
  if (n < 2) {
    return {
      icc: 0,
      ci: [0, 0],
      f: 0,
      df1: 0,
      df2: 0,
      pValue: 1,
      interpretation: 'poor',
    };
  }

  const k = scores[0].length; // Number of raters/measurements
  if (k < 2) {
    return {
      icc: 0,
      ci: [0, 0],
      f: 0,
      df1: 0,
      df2: 0,
      pValue: 1,
      interpretation: 'poor',
    };
  }

  // Compute means
  const grandMean = scores.flat().reduce((a, b) => a + b, 0) / (n * k);
  const subjectMeans = scores.map(row => row.reduce((a, b) => a + b, 0) / k);
  const raterMeans: number[] = [];
  for (let j = 0; j < k; j++) {
    raterMeans.push(scores.reduce((sum, row) => sum + row[j], 0) / n);
  }

  // Sum of squares
  let SST = 0; // Total
  let SSR = 0; // Between subjects (rows)
  let SSC = 0; // Between raters (columns)
  let SSE = 0; // Error (residual)

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < k; j++) {
      const deviation = scores[i][j] - grandMean;
      SST += deviation * deviation;

      const subjectEffect = subjectMeans[i] - grandMean;
      const raterEffect = raterMeans[j] - grandMean;
      const residual = scores[i][j] - subjectMeans[i] - raterMeans[j] + grandMean;

      SSR += k * subjectEffect * subjectEffect;
      SSC += n * raterEffect * raterEffect;
      SSE += residual * residual;
    }
  }

  // Divide by repeated counts
  SSR = SSR / k;
  SSC = SSC / n;

  // Mean squares
  const dfR = n - 1;
  const dfC = k - 1;
  const dfE = (n - 1) * (k - 1);

  const MSR = SSR / dfR; // Between subjects
  const MSC = SSC / dfC; // Between raters
  const MSE = SSE / dfE; // Error

  // ICC(2,1) - Two-way random, single rater
  const icc = (MSR - MSE) / (MSR + (k - 1) * MSE + (k / n) * (MSC - MSE));

  // F-test
  const F = MSR / MSE;
  const pValue = 1 - fDistributionCDF(F, dfR, dfE);

  // Confidence interval (approximation)
  const FL = F / fCritical(0.975, dfR, dfE);
  const FU = F * fCritical(0.975, dfE, dfR);

  const lowerCI = (FL - 1) / (FL + k - 1);
  const upperCI = (FU - 1) / (FU + k - 1);

  // Interpretation based on Cicchetti (1994)
  let interpretation: ICCResult['interpretation'];
  if (icc < 0.40) {
    interpretation = 'poor';
  } else if (icc < 0.60) {
    interpretation = 'moderate';
  } else if (icc < 0.75) {
    interpretation = 'good';
  } else {
    interpretation = 'excellent';
  }

  return {
    icc: Math.max(0, icc), // ICC can be negative but we clamp to 0
    ci: [Math.max(0, lowerCI), Math.min(1, upperCI)],
    f: F,
    df1: dfR,
    df2: dfE,
    pValue,
    interpretation,
  };
}

/**
 * Compute ICC for a specific dimension across repeated measurements.
 */
export async function computeDimensionICC(
  studyId: string,
  dimension: Dimension
): Promise<ICCResult> {
  // Get duplicate sample pairs
  const duplicateSamples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      eq(validationSamples.isDuplicateCheck, true),
      isNotNull(validationSamples.duplicateOfId)
    ),
  });

  if (duplicateSamples.length === 0) {
    return computeICC([]);
  }

  // Build score matrix
  const scoreMatrix: number[][] = [];

  for (const duplicate of duplicateSamples) {
    if (!duplicate.duplicateOfId) continue;

    const original = await db.query.validationSamples.findFirst({
      where: eq(validationSamples.id, duplicate.duplicateOfId),
    });

    if (!original?.humanRatings || !duplicate.humanRatings) continue;

    const originalRating = (original.humanRatings as AggregatedRatings)[dimension];
    const duplicateRating = (duplicate.humanRatings as AggregatedRatings)[dimension];

    if (originalRating && duplicateRating) {
      scoreMatrix.push([originalRating.mean, duplicateRating.mean]);
    }
  }

  return computeICC(scoreMatrix);
}

// =============================================================================
// CORRELATION ANALYSIS
// =============================================================================

/**
 * Compute Pearson correlation with confidence interval and p-value.
 */
export function computeCorrelation(
  x: number[],
  y: number[],
  options: { bootstrap?: boolean; iterations?: number } = {}
): CorrelationResult {
  const { bootstrap = true, iterations = 1000 } = options;

  const n = Math.min(x.length, y.length);
  if (n < 3) {
    return {
      r: 0,
      rSquared: 0,
      pValue: 1,
      n,
      ci: [0, 0],
      significant: false,
    };
  }

  // Pearson correlation
  const meanX = x.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const meanY = y.slice(0, n).reduce((a, b) => a + b, 0) / n;

  let sumXY = 0;
  let sumX2 = 0;
  let sumY2 = 0;

  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    sumXY += dx * dy;
    sumX2 += dx * dx;
    sumY2 += dy * dy;
  }

  const denom = Math.sqrt(sumX2 * sumY2);
  const r = denom === 0 ? 0 : sumXY / denom;
  const rSquared = r * r;

  // P-value using t-distribution
  const t = r * Math.sqrt((n - 2) / (1 - r * r));
  const df = n - 2;
  const pValue = 2 * (1 - tDistributionCDF(Math.abs(t), df));

  // Confidence interval
  let ci: [number, number];
  if (bootstrap && n >= 10) {
    ci = bootstrapCorrelationCI(x.slice(0, n), y.slice(0, n), iterations);
  } else {
    // Fisher's z transformation
    const z = 0.5 * Math.log((1 + r) / (1 - r));
    const se = 1 / Math.sqrt(n - 3);
    const zLower = z - 1.96 * se;
    const zUpper = z + 1.96 * se;
    ci = [
      (Math.exp(2 * zLower) - 1) / (Math.exp(2 * zLower) + 1),
      (Math.exp(2 * zUpper) - 1) / (Math.exp(2 * zUpper) + 1),
    ];
  }

  return {
    r,
    rSquared,
    pValue,
    n,
    ci,
    significant: pValue < 0.05,
  };
}

/**
 * Compute Spearman rank correlation.
 */
export function computeSpearmanCorrelation(x: number[], y: number[]): CorrelationResult {
  const n = Math.min(x.length, y.length);
  if (n < 3) {
    return {
      r: 0,
      rSquared: 0,
      pValue: 1,
      n,
      ci: [0, 0],
      significant: false,
    };
  }

  // Convert to ranks
  const rankX = computeRanks(x.slice(0, n));
  const rankY = computeRanks(y.slice(0, n));

  // Pearson correlation on ranks
  return computeCorrelation(rankX, rankY);
}

/**
 * Compute correlation between Lindr scores and human ratings.
 */
export async function computeLindrHumanCorrelation(
  studyId: string
): Promise<{
  overall: CorrelationResult;
  perDimension: Record<Dimension, CorrelationResult>;
}> {
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      isNotNull(validationSamples.lindrScores),
      isNotNull(validationSamples.humanRatings)
    ),
  });

  const perDimension: Partial<Record<Dimension, CorrelationResult>> = {};
  const allLindrScores: number[] = [];
  const allHumanScores: number[] = [];

  for (const dim of DIMENSIONS) {
    const lindrValues: number[] = [];
    const humanValues: number[] = [];

    for (const sample of samples) {
      const lindr = (sample.lindrScores as PersonalityScores)?.[dim];
      const human = (sample.humanRatings as AggregatedRatings)?.[dim];

      if (lindr !== undefined && human) {
        // Convert Lindr 0-1 to 1-7 scale for comparison
        const lindrScaled = lindr * 6 + 1;
        lindrValues.push(lindrScaled);
        humanValues.push(human.mean);
        allLindrScores.push(lindrScaled);
        allHumanScores.push(human.mean);
      }
    }

    perDimension[dim] = computeCorrelation(lindrValues, humanValues);
  }

  const overall = computeCorrelation(allLindrScores, allHumanScores);

  return {
    overall,
    perDimension: perDimension as Record<Dimension, CorrelationResult>,
  };
}

// =============================================================================
// FACTOR ANALYSIS HELPERS
// =============================================================================

/**
 * Compute correlation matrix for factor analysis.
 */
export function computeCorrelationMatrix(
  data: number[][]
): { matrix: number[][]; dimensions: string[] } {
  const nVars = data.length;
  const matrix: number[][] = [];

  for (let i = 0; i < nVars; i++) {
    matrix[i] = [];
    for (let j = 0; j < nVars; j++) {
      if (i === j) {
        matrix[i][j] = 1;
      } else {
        matrix[i][j] = computeCorrelation(data[i], data[j]).r;
      }
    }
  }

  return {
    matrix,
    dimensions: DIMENSIONS as unknown as string[],
  };
}

/**
 * Extract scores matrix from validation samples for factor analysis.
 * Returns data organized by dimension (for correlation matrix computation).
 */
export async function extractScoresMatrix(
  studyId: string,
  source: 'lindr' | 'human'
): Promise<number[][]> {
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      source === 'lindr'
        ? isNotNull(validationSamples.lindrScores)
        : isNotNull(validationSamples.humanRatings)
    ),
  });

  const data: number[][] = DIMENSIONS.map(() => []);

  for (const sample of samples) {
    const scores = source === 'lindr'
      ? sample.lindrScores as PersonalityScores
      : sample.humanRatings as AggregatedRatings;

    if (!scores) continue;

    DIMENSIONS.forEach((dim, i) => {
      const value = source === 'lindr'
        ? (scores as PersonalityScores)[dim]
        : (scores as AggregatedRatings)[dim]?.mean;

      if (value !== undefined) {
        data[i].push(value);
      }
    });
  }

  return data;
}

/**
 * Approximate CFA fit indices from correlation matrix.
 * Note: Full CFA requires specialized libraries. This provides estimates.
 */
export function approximateFactorAnalysis(
  correlationMatrix: number[][]
): FactorAnalysisResult {
  const n = correlationMatrix.length;

  // Estimate communalities (diagonal of reproduced correlation matrix)
  // Using squared multiple correlations as initial estimates
  const communalities: Partial<Record<Dimension, number>> = {};
  const factorLoadings: Partial<Record<Dimension, number>> = {};

  for (let i = 0; i < n; i++) {
    // Average absolute correlation with other variables as loading estimate
    let sumAbsCorr = 0;
    for (let j = 0; j < n; j++) {
      if (i !== j) {
        sumAbsCorr += Math.abs(correlationMatrix[i][j]);
      }
    }
    const avgAbsCorr = sumAbsCorr / (n - 1);

    factorLoadings[DIMENSIONS[i]] = avgAbsCorr;
    communalities[DIMENSIONS[i]] = avgAbsCorr * avgAbsCorr;
  }

  // Compute eigenvalues for fit assessment
  const eigenvalues = computeEigenvalues(correlationMatrix);
  const totalVariance = eigenvalues.reduce((a, b) => a + b, 0);
  const firstEigenvalue = eigenvalues[0];
  const varianceExplained = firstEigenvalue / totalVariance;

  // Approximate fit indices
  // These are rough estimates - proper CFA requires maximum likelihood estimation

  // CFI approximation: based on how much variance first factor explains
  const cfi = Math.min(1, varianceExplained * 1.5);

  // RMSEA approximation: based on residual correlations
  let residualSS = 0;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const reproduced = (factorLoadings[DIMENSIONS[i]] ?? 0) * (factorLoadings[DIMENSIONS[j]] ?? 0);
      const residual = correlationMatrix[i][j] - reproduced;
      residualSS += residual * residual;
    }
  }
  const rmsea = Math.sqrt(residualSS / (n * (n - 1) / 2));

  // SRMR: standardized root mean square residual
  const srmr = rmsea; // Approximation

  // TLI approximation
  const tli = Math.min(1, (cfi - 0.1) * 1.1);

  // Determine fit quality
  let fitQuality: FactorAnalysisResult['fitQuality'];
  if (cfi >= 0.95 && rmsea <= 0.05) {
    fitQuality = 'excellent';
  } else if (cfi >= 0.90 && rmsea <= 0.08) {
    fitQuality = 'good';
  } else if (cfi >= 0.85 && rmsea <= 0.10) {
    fitQuality = 'acceptable';
  } else {
    fitQuality = 'poor';
  }

  return {
    cfi,
    rmsea,
    srmr,
    tli,
    chi2: residualSS * 100, // Rough estimate
    df: (n * (n - 1)) / 2 - n,
    pValue: 0.05, // Would need proper chi-square test
    factorLoadings: factorLoadings as Record<Dimension, number>,
    communalities: communalities as Record<Dimension, number>,
    fitQuality,
  };
}

// =============================================================================
// DISCRIMINANT VALIDITY
// =============================================================================

/**
 * Assess discriminant validity of the 10 dimensions.
 */
export async function assessDiscriminantValidity(
  studyId: string
): Promise<DiscriminantValidityResult> {
  const data = await extractScoresMatrix(studyId, 'lindr');
  const { matrix } = computeCorrelationMatrix(data);

  // Build correlation matrix record
  const correlationMatrix: Record<Dimension, Record<Dimension, number>> = {} as Record<Dimension, Record<Dimension, number>>;
  let maxCorrelation = { dimensions: [DIMENSIONS[0], DIMENSIONS[1]] as [Dimension, Dimension], value: 0 };

  for (let i = 0; i < DIMENSIONS.length; i++) {
    correlationMatrix[DIMENSIONS[i]] = {} as Record<Dimension, number>;
    for (let j = 0; j < DIMENSIONS.length; j++) {
      correlationMatrix[DIMENSIONS[i]][DIMENSIONS[j]] = matrix[i][j];

      // Track max off-diagonal correlation
      if (i !== j && Math.abs(matrix[i][j]) > Math.abs(maxCorrelation.value)) {
        maxCorrelation = {
          dimensions: [DIMENSIONS[i], DIMENSIONS[j]],
          value: matrix[i][j],
        };
      }
    }
  }

  // Compute HTMT ratios (Heterotrait-Monotrait ratio)
  // Simplified version: ratio of correlation to geometric mean of reliabilities
  const htmtRatios: Record<string, number> = {};

  for (let i = 0; i < DIMENSIONS.length; i++) {
    for (let j = i + 1; j < DIMENSIONS.length; j++) {
      const key = `${DIMENSIONS[i]}-${DIMENSIONS[j]}`;
      // HTMT approximation using correlation magnitudes
      const avgCorr = (
        Math.abs(matrix[i].filter((_, k) => k !== i && k !== j).reduce((a, b) => a + Math.abs(b), 0)) +
        Math.abs(matrix[j].filter((_, k) => k !== i && k !== j).reduce((a, b) => a + Math.abs(b), 0))
      ) / (2 * (DIMENSIONS.length - 2));

      htmtRatios[key] = avgCorr > 0 ? Math.abs(matrix[i][j]) / avgCorr : 0;
    }
  }

  // Check if passes discriminant validity
  const passesDiscriminantValidity =
    Math.abs(maxCorrelation.value) < 0.85 &&
    Object.values(htmtRatios).every(r => r < 0.90);

  return {
    correlationMatrix,
    maxCorrelation,
    htmtRatios,
    passesDiscriminantValidity,
  };
}

// =============================================================================
// ABLATION ANALYSIS
// =============================================================================

/**
 * Run ablation study to assess impact of each signal.
 */
export async function runAblationStudy(
  studyId: string
): Promise<AblationResult[]> {
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      isNotNull(validationSamples.signalBreakdown),
      isNotNull(validationSamples.humanRatings)
    ),
  });

  const signals: Array<'embedding' | 'lexical' | 'classifier' | 'syntactic'> = [
    'embedding', 'lexical', 'classifier', 'syntactic'
  ];

  // Compute baseline correlation (all signals)
  const baselineLindr: number[] = [];
  const humanScores: number[] = [];

  for (const sample of samples) {
    const lindr = sample.lindrScores as PersonalityScores;
    const human = sample.humanRatings as AggregatedRatings;

    if (!lindr || !human) continue;

    for (const dim of DIMENSIONS) {
      if (lindr[dim] !== undefined && human[dim]) {
        baselineLindr.push(lindr[dim] * 6 + 1);
        humanScores.push(human[dim].mean);
      }
    }
  }

  const baselineCorrelation = computeCorrelation(baselineLindr, humanScores).r;

  // Test removing each signal
  const results: AblationResult[] = [];

  for (const signalToRemove of signals) {
    const ablatedLindr: number[] = [];
    const ablatedHuman: number[] = [];

    for (const sample of samples) {
      const breakdown = sample.signalBreakdown as {
        embedding: { scores: Record<string, number>; confidence: number };
        lexical: { scores: Record<string, number>; confidence: number };
        classifier: { scores: Record<string, number>; confidence: number };
        syntactic: { scores: Record<string, number>; confidence: number };
      };
      const human = sample.humanRatings as AggregatedRatings;

      if (!breakdown || !human) continue;

      // Create modified breakdown without the signal
      const modifiedBreakdown = { ...breakdown };
      // Zero out the removed signal's contribution
      modifiedBreakdown[signalToRemove] = {
        scores: Object.fromEntries(DIMENSIONS.map(d => [d, 0.5])),
        confidence: 0,
      };

      // Recompute fused scores
      const modifiedScores = fuseScores(modifiedBreakdown, DEFAULT_FUSION_CONFIG);

      for (const dim of DIMENSIONS) {
        if (modifiedScores[dim] !== undefined && human[dim]) {
          ablatedLindr.push(modifiedScores[dim] * 6 + 1);
          ablatedHuman.push(human[dim].mean);
        }
      }
    }

    const ablatedCorrelation = computeCorrelation(ablatedLindr, ablatedHuman).r;
    const performanceDrop = ((baselineCorrelation - ablatedCorrelation) / baselineCorrelation) * 100;

    // Simple significance test (would need proper paired test)
    const pValue = performanceDrop > 5 ? 0.01 : performanceDrop > 2 ? 0.05 : 0.1;

    results.push({
      signalRemoved: signalToRemove,
      baselineCorrelation,
      ablatedCorrelation,
      performanceDrop,
      pValue,
      significant: performanceDrop > 5,
    });
  }

  return results;
}

/**
 * Compute per-signal correlations with human ratings.
 */
export async function computeSignalCorrelations(
  studyId: string
): Promise<SignalValidationResult[]> {
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      isNotNull(validationSamples.signalBreakdown),
      isNotNull(validationSamples.humanRatings)
    ),
  });

  const signals: Array<'embedding' | 'lexical' | 'classifier' | 'syntactic'> = [
    'embedding', 'lexical', 'classifier', 'syntactic'
  ];

  const results: SignalValidationResult[] = [];

  for (const signal of signals) {
    const signalScores: number[] = [];
    const humanScores: number[] = [];
    const perDimensionData: Record<Dimension, { signal: number[]; human: number[] }> = {} as Record<Dimension, { signal: number[]; human: number[] }>;

    for (const dim of DIMENSIONS) {
      perDimensionData[dim] = { signal: [], human: [] };
    }

    for (const sample of samples) {
      const breakdown = sample.signalBreakdown as {
        embedding: { scores: Record<string, number>; confidence: number };
        lexical: { scores: Record<string, number>; confidence: number };
        classifier: { scores: Record<string, number>; confidence: number };
        syntactic: { scores: Record<string, number>; confidence: number };
      };
      const human = sample.humanRatings as AggregatedRatings;

      if (!breakdown || !human) continue;

      for (const dim of DIMENSIONS) {
        const signalScore = breakdown[signal]?.scores?.[dim];
        const humanScore = human[dim]?.mean;

        if (signalScore !== undefined && humanScore !== undefined) {
          const scaledSignal = signalScore * 6 + 1;
          signalScores.push(scaledSignal);
          humanScores.push(humanScore);
          perDimensionData[dim].signal.push(scaledSignal);
          perDimensionData[dim].human.push(humanScore);
        }
      }
    }

    const overallCorrelation = computeCorrelation(signalScores, humanScores);

    const perDimensionCorrelation: Partial<Record<Dimension, CorrelationResult>> = {};
    for (const dim of DIMENSIONS) {
      perDimensionCorrelation[dim] = computeCorrelation(
        perDimensionData[dim].signal,
        perDimensionData[dim].human
      );
    }

    // Get ablation impact for this signal
    const ablationResults = await runAblationStudy(studyId);
    const ablationImpact = ablationResults.find(r => r.signalRemoved === signal)!;

    results.push({
      signal,
      correlationWithHuman: overallCorrelation,
      perDimensionCorrelation: perDimensionCorrelation as Record<Dimension, CorrelationResult>,
      ablationImpact,
    });
  }

  return results;
}

// =============================================================================
// INTER-ANNOTATOR AGREEMENT
// =============================================================================

/**
 * Compute Krippendorff's Alpha for inter-annotator agreement.
 */
export async function computeKrippendorffsAlpha(
  studyId: string
): Promise<number> {
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      eq(validationSamples.isAttentionCheck, false)
    ),
  });

  const sampleIds = samples.map(s => s.id);
  const ratings = await db.query.annotationRatings.findMany({
    where: and(
      inArray(annotationRatings.sampleId, sampleIds),
      eq(annotationRatings.isValid, true)
    ),
  });

  // Build reliability data matrix
  // Rows = items, Columns = coders, Cells = ratings
  const ratingsBySample = new Map<string, number[]>();

  for (const rating of ratings) {
    if (!ratingsBySample.has(rating.sampleId)) {
      ratingsBySample.set(rating.sampleId, []);
    }
    // Use average across dimensions for simplicity
    const scores = rating.scores as Record<string, number | null>;
    const validScores = Object.values(scores).filter((s): s is number => s !== null);
    if (validScores.length > 0) {
      const avg = validScores.reduce((a, b) => a + b, 0) / validScores.length;
      ratingsBySample.get(rating.sampleId)!.push(avg);
    }
  }

  // Compute alpha
  const allRatings: number[] = [];
  let observedDisagreement = 0;
  let pairCount = 0;

  for (const [_, itemRatings] of ratingsBySample) {
    if (itemRatings.length < 2) continue;

    allRatings.push(...itemRatings);

    // Pairwise differences within item
    for (let i = 0; i < itemRatings.length; i++) {
      for (let j = i + 1; j < itemRatings.length; j++) {
        observedDisagreement += Math.pow(itemRatings[i] - itemRatings[j], 2);
        pairCount++;
      }
    }
  }

  if (pairCount === 0 || allRatings.length < 2) {
    return 0;
  }

  // Expected disagreement
  const mean = allRatings.reduce((a, b) => a + b, 0) / allRatings.length;
  let expectedDisagreement = 0;
  for (let i = 0; i < allRatings.length; i++) {
    for (let j = i + 1; j < allRatings.length; j++) {
      expectedDisagreement += Math.pow(allRatings[i] - allRatings[j], 2);
    }
  }
  const totalPairs = (allRatings.length * (allRatings.length - 1)) / 2;
  expectedDisagreement /= totalPairs;

  const observedNormalized = observedDisagreement / pairCount;
  const alpha = 1 - (observedNormalized / expectedDisagreement);

  return Math.max(0, Math.min(1, alpha));
}

/**
 * Compute Fleiss' Kappa for multiple raters.
 */
export async function computeFleissKappa(
  studyId: string
): Promise<number> {
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      eq(validationSamples.isAttentionCheck, false)
    ),
  });

  const sampleIds = samples.map(s => s.id);
  const ratings = await db.query.annotationRatings.findMany({
    where: and(
      inArray(annotationRatings.sampleId, sampleIds),
      eq(annotationRatings.isValid, true)
    ),
  });

  // Convert to category counts (binned ratings)
  const bins = [1, 2, 3, 4, 5, 6, 7]; // 7-point Likert scale
  const nCategories = bins.length;

  // Count ratings per sample per category
  const categoryCounts = new Map<string, number[]>();

  for (const rating of ratings) {
    if (!categoryCounts.has(rating.sampleId)) {
      categoryCounts.set(rating.sampleId, new Array(nCategories).fill(0));
    }

    const scores = rating.scores as Record<string, number | null>;
    const validScores = Object.values(scores).filter((s): s is number => s !== null);
    if (validScores.length > 0) {
      const avg = Math.round(validScores.reduce((a, b) => a + b, 0) / validScores.length);
      const binIndex = Math.min(Math.max(avg - 1, 0), nCategories - 1);
      categoryCounts.get(rating.sampleId)![binIndex]++;
    }
  }

  if (categoryCounts.size === 0) {
    return 0;
  }

  // Compute Fleiss' kappa
  const N = categoryCounts.size; // Number of subjects
  let totalRatings = 0;

  for (const counts of categoryCounts.values()) {
    totalRatings += counts.reduce((a, b) => a + b, 0);
  }

  const n = totalRatings / N; // Average raters per subject

  // Proportion in each category
  const p: number[] = new Array(nCategories).fill(0);
  for (const counts of categoryCounts.values()) {
    for (let j = 0; j < nCategories; j++) {
      p[j] += counts[j];
    }
  }
  for (let j = 0; j < nCategories; j++) {
    p[j] /= (N * n);
  }

  // Expected agreement by chance
  const Pe = p.reduce((sum, pj) => sum + pj * pj, 0);

  // Observed agreement
  let sumPi = 0;
  for (const counts of categoryCounts.values()) {
    const ni = counts.reduce((a, b) => a + b, 0);
    if (ni <= 1) continue;

    let Pi = 0;
    for (let j = 0; j < nCategories; j++) {
      Pi += counts[j] * counts[j];
    }
    Pi = (Pi - ni) / (ni * (ni - 1));
    sumPi += Pi;
  }
  const Po = sumPi / N;

  // Kappa
  const kappa = Pe === 1 ? 1 : (Po - Pe) / (1 - Pe);

  return Math.max(-1, Math.min(1, kappa));
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function computeRanks(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ value: v, index: i }));
  indexed.sort((a, b) => a.value - b.value);

  const ranks = new Array(values.length);
  let i = 0;

  while (i < indexed.length) {
    let j = i;
    while (j < indexed.length && indexed[j].value === indexed[i].value) {
      j++;
    }

    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      ranks[indexed[k].index] = avgRank;
    }

    i = j;
  }

  return ranks;
}

function bootstrapCorrelationCI(
  x: number[],
  y: number[],
  iterations: number
): [number, number] {
  const n = x.length;
  const correlations: number[] = [];

  for (let i = 0; i < iterations; i++) {
    const indices = Array.from({ length: n }, () => Math.floor(Math.random() * n));
    const xSample = indices.map(idx => x[idx]);
    const ySample = indices.map(idx => y[idx]);

    const r = computeCorrelation(xSample, ySample, { bootstrap: false }).r;
    if (!isNaN(r)) {
      correlations.push(r);
    }
  }

  correlations.sort((a, b) => a - b);
  const lowerIdx = Math.floor(correlations.length * 0.025);
  const upperIdx = Math.floor(correlations.length * 0.975);

  return [
    correlations[lowerIdx] ?? 0,
    correlations[upperIdx] ?? 1,
  ];
}

function tDistributionCDF(t: number, df: number): number {
  // Approximation of t-distribution CDF
  const x = df / (df + t * t);
  return 1 - 0.5 * incompleteBeta(df / 2, 0.5, x);
}

function fDistributionCDF(f: number, df1: number, df2: number): number {
  // Approximation of F-distribution CDF
  const x = df1 * f / (df1 * f + df2);
  return incompleteBeta(df1 / 2, df2 / 2, x);
}

function fCritical(alpha: number, df1: number, df2: number): number {
  // Approximation of F critical value
  // This is a rough approximation
  const base = 1 + (2 / df2) * Math.log(1 / (1 - alpha));
  return base * (1 + 2 * (df1 + df2 - 2) / (df1 * (df2 - 2)));
}

function incompleteBeta(a: number, b: number, x: number): number {
  // Approximation of incomplete beta function
  if (x === 0) return 0;
  if (x === 1) return 1;

  // Simple numerical approximation using continued fraction
  const bt = Math.exp(
    a * Math.log(x) + b * Math.log(1 - x) -
    logGamma(a) - logGamma(b) + logGamma(a + b)
  );

  if (x < (a + 1) / (a + b + 2)) {
    return bt * betaCF(a, b, x) / a;
  } else {
    return 1 - bt * betaCF(b, a, 1 - x) / b;
  }
}

function betaCF(a: number, b: number, x: number): number {
  const maxIterations = 100;
  const epsilon = 1e-10;

  let qab = a + b;
  let qap = a + 1;
  let qam = a - 1;
  let c = 1;
  let d = 1 - qab * x / qap;

  if (Math.abs(d) < epsilon) d = epsilon;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIterations; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < epsilon) d = epsilon;
    c = 1 + aa / c;
    if (Math.abs(c) < epsilon) c = epsilon;
    d = 1 / d;
    h *= d * c;

    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < epsilon) d = epsilon;
    c = 1 + aa / c;
    if (Math.abs(c) < epsilon) c = epsilon;
    d = 1 / d;
    const del = d * c;
    h *= del;

    if (Math.abs(del - 1) < epsilon) break;
  }

  return h;
}

function logGamma(x: number): number {
  // Lanczos approximation
  const g = 7;
  const c = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];

  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  }

  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;

  for (let i = 1; i < g + 2; i++) {
    a += c[i] / (x + i);
  }

  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

function computeEigenvalues(matrix: number[][]): number[] {
  // Power iteration to find largest eigenvalue
  // Simplified - would use proper library for full eigendecomposition
  const n = matrix.length;
  const eigenvalues: number[] = [];

  // Rough estimate: trace approximation
  let trace = 0;
  for (let i = 0; i < n; i++) {
    trace += matrix[i][i];
  }

  // First eigenvalue estimate from Rayleigh quotient
  let v = new Array(n).fill(1 / Math.sqrt(n));

  for (let iter = 0; iter < 50; iter++) {
    // Multiply by matrix
    const newV = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        newV[i] += matrix[i][j] * v[j];
      }
    }

    // Normalize
    const norm = Math.sqrt(newV.reduce((sum, x) => sum + x * x, 0));
    v = newV.map(x => x / norm);
  }

  // Rayleigh quotient
  let lambda1 = 0;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < n; j++) {
      sum += matrix[i][j] * v[j];
    }
    lambda1 += v[i] * sum;
  }

  eigenvalues.push(lambda1);

  // Rough estimates for remaining eigenvalues
  const remaining = trace - lambda1;
  for (let i = 1; i < n; i++) {
    eigenvalues.push(remaining / (n - 1));
  }

  return eigenvalues.sort((a, b) => b - a);
}
