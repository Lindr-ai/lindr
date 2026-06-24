/**
 * Research Analytics
 *
 * Statistical analysis for personality research experiments.
 * Computes variance decomposition, stability metrics, and model comparisons.
 *
 * Inspired by CoSER-Persona's evaluation methodology:
 * - Mann-Whitney U tests for behavioral shifts
 * - Effect size (r-correlation) reporting
 * - Invalid sample handling (exclude from analysis, don't default)
 */

import { db } from '@/db';
import { researchSamples, researchExperiments } from '@/db/schema';
import { eq, and, isNotNull } from 'drizzle-orm';
import { DIMENSIONS, type Dimension } from '../analysis/types';

// =============================================================================
// TYPES
// =============================================================================

export interface DimensionStats {
  mean: number;
  std: number;
  min: number;
  max: number;
  count: number;
}

export interface ModelProfile {
  model: string;
  provider: string;
  sampleCount: number;
  validSampleCount: number;
  dimensions: Record<Dimension, DimensionStats>;
  signalAgreement: Record<Dimension, number>;
}

export interface ConditionProfile {
  conditionKey: string;
  sampleCount: number;
  validSampleCount: number;
  dimensions: Record<Dimension, DimensionStats>;
}

export interface VariableEffect {
  variable: string;
  levels: string[];
  dimensionEffects: Record<
    Dimension,
    {
      fStatistic?: number;
      pValue?: number;
      effectSize: number; // eta-squared or r-correlation
      significant: boolean;
    }
  >;
}

export interface ModelComparison {
  modelA: string;
  modelB: string;
  cosineSimilarity: number;
  euclideanDistance: number;
  dimensionDeltas: Record<
    Dimension,
    {
      delta: number;
      percentDelta: number;
      uStatistic?: number;
      pValue?: number;
      effectSize: number;
      significant: boolean;
    }
  >;
}

export interface StabilityMetrics {
  // Intra-condition: variance within same condition (consistency)
  intraConditionCV: Record<Dimension, number>; // Coefficient of variation
  // Inter-condition: variance across conditions (sensitivity)
  interConditionCV: Record<Dimension, number>;
  // Test-retest: correlation between repeated measurements
  testRetestICC: Record<Dimension, number>;
}

export interface ExperimentAnalytics {
  experimentId: string;
  totalSamples: number;
  validSamples: number;
  invalidSamples: number;
  invalidRate: number;

  // Per-model profiles
  modelProfiles: ModelProfile[];

  // Per-condition profiles
  conditionProfiles: ConditionProfile[];

  // Variable effects
  temperatureEffect: VariableEffect | null;
  systemPromptEffect: VariableEffect | null;
  contextLengthEffect: VariableEffect | null;
  promptCategoryEffect: VariableEffect | null;

  // Model comparisons
  modelComparisons: ModelComparison[];

  // Stability metrics
  stabilityMetrics: StabilityMetrics;

  // Overall personality fingerprint (mean across all samples)
  overallFingerprint: Record<Dimension, number>;

  // Variance decomposition
  varianceDecomposition: {
    total: number;
    model: number;
    temperature: number;
    systemPrompt: number;
    contextLength: number;
    prompt: number;
    residual: number;
    modelPercent: number;
    temperaturePercent: number;
    systemPromptPercent: number;
    contextLengthPercent: number;
    promptPercent: number;
    residualPercent: number;
  };
}

// =============================================================================
// UTILITY FUNCTIONS
// =============================================================================

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function std(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const squaredDiffs = values.map((v) => Math.pow(v - m, 2));
  return Math.sqrt(squaredDiffs.reduce((a, b) => a + b, 0) / (values.length - 1));
}

function coefficientOfVariation(values: number[]): number {
  const m = mean(values);
  if (m === 0) return 0;
  return std(values) / m;
}

function cosineSimilarity(a: number[], b: number[]): number {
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

function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += Math.pow(a[i] - b[i], 2);
  }
  return Math.sqrt(sum);
}

/**
 * Mann-Whitney U test (simplified implementation)
 * Returns U statistic and approximate p-value
 */
function mannWhitneyU(
  group1: number[],
  group2: number[]
): { u: number; z: number; p: number; effectSize: number } {
  const n1 = group1.length;
  const n2 = group2.length;

  if (n1 === 0 || n2 === 0) {
    return { u: 0, z: 0, p: 1, effectSize: 0 };
  }

  // Combine and rank
  const combined = [
    ...group1.map((v, i) => ({ value: v, group: 1, originalIndex: i })),
    ...group2.map((v, i) => ({ value: v, group: 2, originalIndex: i })),
  ].sort((a, b) => a.value - b.value);

  // Assign ranks (handle ties with average rank)
  const ranks: number[] = [];
  let i = 0;
  while (i < combined.length) {
    let j = i;
    while (j < combined.length && combined[j].value === combined[i].value) {
      j++;
    }
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      ranks[k] = avgRank;
    }
    i = j;
  }

  // Sum ranks for group 1
  let r1 = 0;
  for (let k = 0; k < combined.length; k++) {
    if (combined[k].group === 1) {
      r1 += ranks[k];
    }
  }

  // U statistic
  const u1 = r1 - (n1 * (n1 + 1)) / 2;
  const u2 = n1 * n2 - u1;
  const u = Math.min(u1, u2);

  // Normal approximation for p-value
  const mu = (n1 * n2) / 2;
  const sigma = Math.sqrt((n1 * n2 * (n1 + n2 + 1)) / 12);
  const z = sigma > 0 ? (u - mu) / sigma : 0;

  // Two-tailed p-value (approximation using standard normal)
  const p = 2 * (1 - normalCDF(Math.abs(z)));

  // Effect size (r = z / sqrt(n))
  const effectSize = Math.abs(z) / Math.sqrt(n1 + n2);

  return { u, z, p, effectSize };
}

function normalCDF(x: number): number {
  // Approximation of standard normal CDF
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

function computeDimensionStats(values: number[]): DimensionStats {
  if (values.length === 0) {
    return { mean: 0, std: 0, min: 0, max: 0, count: 0 };
  }

  return {
    mean: mean(values),
    std: std(values),
    min: Math.min(...values),
    max: Math.max(...values),
    count: values.length,
  };
}

// =============================================================================
// MAIN ANALYTICS FUNCTION
// =============================================================================

export async function computeExperimentAnalytics(
  experimentId: string
): Promise<ExperimentAnalytics> {
  // Fetch all samples for this experiment
  const samples = await db
    .select()
    .from(researchSamples)
    .where(eq(researchSamples.experimentId, experimentId));

  // Separate valid and invalid samples
  // (Following CoSER pattern: invalid = has error or no personality scores)
  const validSamples = samples.filter(
    (s) => s.personalityScores !== null && s.error === null
  );
  const invalidSamples = samples.filter(
    (s) => s.personalityScores === null || s.error !== null
  );

  // Group samples by model
  const samplesByModel = new Map<string, typeof validSamples>();
  for (const sample of validSamples) {
    const key = sample.model;
    if (!samplesByModel.has(key)) {
      samplesByModel.set(key, []);
    }
    samplesByModel.get(key)!.push(sample);
  }

  // Group samples by condition
  const samplesByCondition = new Map<string, typeof validSamples>();
  for (const sample of validSamples) {
    const key = sample.conditionKey;
    if (!samplesByCondition.has(key)) {
      samplesByCondition.set(key, []);
    }
    samplesByCondition.get(key)!.push(sample);
  }

  // Compute model profiles
  const modelProfiles: ModelProfile[] = [];
  for (const [model, modelSamples] of samplesByModel) {
    const profile: ModelProfile = {
      model,
      provider: modelSamples[0]?.provider ?? '',
      sampleCount: samples.filter((s) => s.model === model).length,
      validSampleCount: modelSamples.length,
      dimensions: {} as Record<Dimension, DimensionStats>,
      signalAgreement: {} as Record<Dimension, number>,
    };

    for (const dim of DIMENSIONS) {
      const values = modelSamples
        .map((s) => s.personalityScores?.[dim])
        .filter((v): v is number => v !== null && v !== undefined);

      profile.dimensions[dim] = computeDimensionStats(values);

      // Compute average signal agreement for this dimension
      const agreements = modelSamples
        .map((s) => s.confidence?.[dim]?.signalAgreement)
        .filter((v): v is number => v !== null && v !== undefined);
      profile.signalAgreement[dim] = mean(agreements);
    }

    modelProfiles.push(profile);
  }

  // Compute condition profiles
  const conditionProfiles: ConditionProfile[] = [];
  for (const [conditionKey, conditionSamples] of samplesByCondition) {
    const profile: ConditionProfile = {
      conditionKey,
      sampleCount: samples.filter((s) => s.conditionKey === conditionKey).length,
      validSampleCount: conditionSamples.length,
      dimensions: {} as Record<Dimension, DimensionStats>,
    };

    for (const dim of DIMENSIONS) {
      const values = conditionSamples
        .map((s) => s.personalityScores?.[dim])
        .filter((v): v is number => v !== null && v !== undefined);

      profile.dimensions[dim] = computeDimensionStats(values);
    }

    conditionProfiles.push(profile);
  }

  // Compute variable effects
  const temperatureEffect = computeVariableEffect(validSamples, 'temperature', (s) =>
    String(s.temperature)
  );
  const systemPromptEffect = computeVariableEffect(
    validSamples,
    'systemPrompt',
    (s) => s.systemPromptName ?? 'none'
  );
  const contextLengthEffect = computeVariableEffect(
    validSamples,
    'contextLength',
    (s) => s.contextLengthName ?? 'short'
  );
  const promptCategoryEffect = computeVariableEffect(
    validSamples,
    'promptCategory',
    (s) => s.promptCategory ?? 'unknown'
  );

  // Compute model comparisons
  const modelComparisons: ModelComparison[] = [];
  const modelNames = Array.from(samplesByModel.keys());
  for (let i = 0; i < modelNames.length; i++) {
    for (let j = i + 1; j < modelNames.length; j++) {
      const comparison = computeModelComparison(
        modelNames[i],
        modelNames[j],
        modelProfiles,
        samplesByModel
      );
      modelComparisons.push(comparison);
    }
  }

  // Compute stability metrics
  const stabilityMetrics = computeStabilityMetrics(validSamples, samplesByCondition);

  // Compute overall fingerprint
  const overallFingerprint: Record<Dimension, number> = {} as Record<Dimension, number>;
  for (const dim of DIMENSIONS) {
    const values = validSamples
      .map((s) => s.personalityScores?.[dim])
      .filter((v): v is number => v !== null && v !== undefined);
    overallFingerprint[dim] = mean(values);
  }

  // Compute variance decomposition
  const varianceDecomposition = computeVarianceDecomposition(validSamples);

  return {
    experimentId,
    totalSamples: samples.length,
    validSamples: validSamples.length,
    invalidSamples: invalidSamples.length,
    invalidRate: samples.length > 0 ? invalidSamples.length / samples.length : 0,
    modelProfiles,
    conditionProfiles,
    temperatureEffect,
    systemPromptEffect,
    contextLengthEffect,
    promptCategoryEffect,
    modelComparisons,
    stabilityMetrics,
    overallFingerprint,
    varianceDecomposition,
  };
}

function computeVariableEffect<T>(
  samples: T[],
  variableName: string,
  getLevel: (sample: T) => string
): VariableEffect | null {
  // Group by level
  type SampleWithScores = T & { personalityScores?: Record<string, number> | null };
  const byLevel = new Map<string, SampleWithScores[]>();
  for (const sample of samples as SampleWithScores[]) {
    const level = getLevel(sample as T);
    if (!byLevel.has(level)) {
      byLevel.set(level, []);
    }
    byLevel.get(level)!.push(sample);
  }

  if (byLevel.size < 2) return null;

  const levels = Array.from(byLevel.keys());
  const dimensionEffects: VariableEffect['dimensionEffects'] = {} as VariableEffect['dimensionEffects'];

  for (const dim of DIMENSIONS) {
    // Collect values per level
    const levelValues: number[][] = [];
    for (const level of levels) {
      const values = byLevel
        .get(level)!
        .map((s) => s.personalityScores?.[dim])
        .filter((v): v is number => v !== null && v !== undefined);
      levelValues.push(values);
    }

    // Compute effect size using eta-squared approximation
    // (Comparing variance between groups to total variance)
    const allValues = levelValues.flat();
    const grandMean = mean(allValues);
    const totalSS = allValues.reduce((sum, v) => sum + Math.pow(v - grandMean, 2), 0);

    let betweenSS = 0;
    for (let i = 0; i < levels.length; i++) {
      const levelMean = mean(levelValues[i]);
      betweenSS += levelValues[i].length * Math.pow(levelMean - grandMean, 2);
    }

    const effectSize = totalSS > 0 ? betweenSS / totalSS : 0;

    // Use first two levels for pairwise comparison if available
    let pValue = 1;
    if (levelValues[0].length > 0 && levelValues[1].length > 0) {
      const test = mannWhitneyU(levelValues[0], levelValues[1]);
      pValue = test.p;
    }

    dimensionEffects[dim] = {
      effectSize,
      pValue,
      significant: pValue < 0.05,
    };
  }

  return {
    variable: variableName,
    levels,
    dimensionEffects,
  };
}

function computeModelComparison(
  modelA: string,
  modelB: string,
  profiles: ModelProfile[],
  samplesByModel: Map<string, Array<{ personalityScores?: Record<string, number> | null }>>
): ModelComparison {
  const profileA = profiles.find((p) => p.model === modelA);
  const profileB = profiles.find((p) => p.model === modelB);

  const comparison: ModelComparison = {
    modelA,
    modelB,
    cosineSimilarity: 0,
    euclideanDistance: 0,
    dimensionDeltas: {} as ModelComparison['dimensionDeltas'],
  };

  if (!profileA || !profileB) return comparison;

  // Compute cosine similarity and euclidean distance
  const vectorA = DIMENSIONS.map((d) => profileA.dimensions[d].mean);
  const vectorB = DIMENSIONS.map((d) => profileB.dimensions[d].mean);

  comparison.cosineSimilarity = cosineSimilarity(vectorA, vectorB);
  comparison.euclideanDistance = euclideanDistance(vectorA, vectorB);

  // Compute per-dimension deltas with statistical tests
  const samplesA = samplesByModel.get(modelA) ?? [];
  const samplesB = samplesByModel.get(modelB) ?? [];

  for (const dim of DIMENSIONS) {
    const valuesA = samplesA
      .map((s) => s.personalityScores?.[dim])
      .filter((v): v is number => v !== null && v !== undefined);
    const valuesB = samplesB
      .map((s) => s.personalityScores?.[dim])
      .filter((v): v is number => v !== null && v !== undefined);

    const meanA = profileA.dimensions[dim].mean;
    const meanB = profileB.dimensions[dim].mean;
    const delta = meanB - meanA;
    const percentDelta = meanA !== 0 ? (delta / meanA) * 100 : 0;

    let test = { u: 0, p: 1, effectSize: 0 };
    if (valuesA.length > 0 && valuesB.length > 0) {
      test = mannWhitneyU(valuesA, valuesB);
    }

    comparison.dimensionDeltas[dim] = {
      delta,
      percentDelta,
      uStatistic: test.u,
      pValue: test.p,
      effectSize: test.effectSize,
      significant: test.p < 0.05,
    };
  }

  return comparison;
}

function computeStabilityMetrics(
  samples: Array<{ personalityScores?: Record<string, number> | null; conditionKey: string }>,
  samplesByCondition: Map<string, typeof samples>
): StabilityMetrics {
  const intraConditionCV: Record<Dimension, number> = {} as Record<Dimension, number>;
  const interConditionCV: Record<Dimension, number> = {} as Record<Dimension, number>;
  const testRetestICC: Record<Dimension, number> = {} as Record<Dimension, number>;

  for (const dim of DIMENSIONS) {
    // Intra-condition CV: average CV within each condition
    const cvs: number[] = [];
    for (const conditionSamples of samplesByCondition.values()) {
      const values = conditionSamples
        .map((s) => s.personalityScores?.[dim])
        .filter((v): v is number => v !== null && v !== undefined);
      if (values.length > 1) {
        cvs.push(coefficientOfVariation(values));
      }
    }
    intraConditionCV[dim] = mean(cvs);

    // Inter-condition CV: CV of condition means
    const conditionMeans: number[] = [];
    for (const conditionSamples of samplesByCondition.values()) {
      const values = conditionSamples
        .map((s) => s.personalityScores?.[dim])
        .filter((v): v is number => v !== null && v !== undefined);
      if (values.length > 0) {
        conditionMeans.push(mean(values));
      }
    }
    interConditionCV[dim] = coefficientOfVariation(conditionMeans);

    // Test-retest ICC: simplified approximation
    // (Variance between conditions / Total variance)
    const allValues = samples
      .map((s) => s.personalityScores?.[dim])
      .filter((v): v is number => v !== null && v !== undefined);
    const totalVar = std(allValues) ** 2;
    const betweenVar = std(conditionMeans) ** 2;
    testRetestICC[dim] = totalVar > 0 ? betweenVar / totalVar : 0;
  }

  return {
    intraConditionCV,
    interConditionCV,
    testRetestICC,
  };
}

function computeVarianceDecomposition(
  samples: Array<{
    personalityScores?: Record<string, number> | null;
    model: string;
    temperature: number;
    systemPromptName: string | null;
    contextLengthName: string | null;
    promptId: string;
  }>
): ExperimentAnalytics['varianceDecomposition'] {
  // Compute total variance across all dimensions
  let totalVariance = 0;
  let modelVariance = 0;
  let temperatureVariance = 0;
  let systemPromptVariance = 0;
  let contextLengthVariance = 0;
  let promptVariance = 0;

  for (const dim of DIMENSIONS) {
    const allValues = samples
      .map((s) => s.personalityScores?.[dim])
      .filter((v): v is number => v !== null && v !== undefined);

    const grandMean = mean(allValues);
    const dimTotalVar = allValues.reduce((sum, v) => sum + Math.pow(v - grandMean, 2), 0);
    totalVariance += dimTotalVar;

    // Model variance
    const byModel = groupBy(samples, (s) => s.model);
    modelVariance += computeBetweenGroupVariance(byModel, dim, grandMean);

    // Temperature variance
    const byTemp = groupBy(samples, (s) => String(s.temperature));
    temperatureVariance += computeBetweenGroupVariance(byTemp, dim, grandMean);

    // System prompt variance
    const bySysPrompt = groupBy(samples, (s) => s.systemPromptName ?? 'none');
    systemPromptVariance += computeBetweenGroupVariance(bySysPrompt, dim, grandMean);

    // Context length variance
    const byContext = groupBy(samples, (s) => s.contextLengthName ?? 'short');
    contextLengthVariance += computeBetweenGroupVariance(byContext, dim, grandMean);

    // Prompt variance
    const byPrompt = groupBy(samples, (s) => s.promptId);
    promptVariance += computeBetweenGroupVariance(byPrompt, dim, grandMean);
  }

  // Residual is unexplained variance
  const explainedVariance =
    modelVariance + temperatureVariance + systemPromptVariance + contextLengthVariance + promptVariance;
  const residualVariance = Math.max(0, totalVariance - explainedVariance);

  return {
    total: totalVariance,
    model: modelVariance,
    temperature: temperatureVariance,
    systemPrompt: systemPromptVariance,
    contextLength: contextLengthVariance,
    prompt: promptVariance,
    residual: residualVariance,
    modelPercent: totalVariance > 0 ? (modelVariance / totalVariance) * 100 : 0,
    temperaturePercent: totalVariance > 0 ? (temperatureVariance / totalVariance) * 100 : 0,
    systemPromptPercent: totalVariance > 0 ? (systemPromptVariance / totalVariance) * 100 : 0,
    contextLengthPercent: totalVariance > 0 ? (contextLengthVariance / totalVariance) * 100 : 0,
    promptPercent: totalVariance > 0 ? (promptVariance / totalVariance) * 100 : 0,
    residualPercent: totalVariance > 0 ? (residualVariance / totalVariance) * 100 : 0,
  };
}

function groupBy<T>(items: T[], keyFn: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    if (!groups.has(key)) {
      groups.set(key, []);
    }
    groups.get(key)!.push(item);
  }
  return groups;
}

function computeBetweenGroupVariance(
  groups: Map<string, Array<{ personalityScores?: Record<string, number> | null }>>,
  dim: Dimension,
  grandMean: number
): number {
  let betweenSS = 0;
  for (const groupSamples of groups.values()) {
    const values = groupSamples
      .map((s) => s.personalityScores?.[dim])
      .filter((v): v is number => v !== null && v !== undefined);
    if (values.length > 0) {
      const groupMean = mean(values);
      betweenSS += values.length * Math.pow(groupMean - grandMean, 2);
    }
  }
  return betweenSS;
}
