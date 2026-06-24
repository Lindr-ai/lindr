/**
 * Annotation Import Module
 *
 * Imports annotations from crowdsourced platforms (Prolific, MTurk).
 * Computes annotator quality metrics, aggregates ratings, and flags issues.
 */

import { db } from '@/db';
import {
  validationSamples,
  annotationRatings,
  annotatorMetrics,
  validationStudies,
} from '@/db/schema';
import { eq, and, inArray, sql } from 'drizzle-orm';
import { DIMENSIONS, type Dimension } from '../analysis/types';
import type {
  ProlificImportRow,
  LikertScores,
  AggregatedRatings,
  AnnotationPlatform,
  AnnotatorQuality,
  WeightedRating,
} from './types';

// =============================================================================
// TYPES
// =============================================================================

export interface ImportResult {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  newAnnotations: number;
  duplicateAnnotations: number;
  annotatorCount: number;
  errors: Array<{ row: number; error: string }>;
}

export interface AggregationResult {
  sampleId: string;
  ratings: AggregatedRatings;
  annotatorCount: number;
  needsAdditionalRater: boolean;
  maxSpread: number;
  disagreementFlags: Dimension[];
}

// =============================================================================
// MAIN IMPORT FUNCTIONS
// =============================================================================

/**
 * Import annotations from Prolific CSV export.
 */
export async function importProlificAnnotations(
  studyId: string,
  data: string | ProlificImportRow[],
  options: {
    batchId?: string;
    validateAttentionChecks?: boolean;
    updateAnnotatorMetrics?: boolean;
  } = {}
): Promise<ImportResult> {
  const {
    batchId,
    validateAttentionChecks = true,
    updateAnnotatorMetrics = true,
  } = options;

  // Parse CSV if string
  const rows: ProlificImportRow[] = typeof data === 'string'
    ? parseCSV(data)
    : data;

  const result: ImportResult = {
    totalRows: rows.length,
    validRows: 0,
    invalidRows: 0,
    newAnnotations: 0,
    duplicateAnnotations: 0,
    annotatorCount: 0,
    errors: [],
  };

  const seenAnnotators = new Set<string>();
  const annotationInserts: Array<{
    sampleId: string;
    annotatorId: string;
    platform: AnnotationPlatform;
    scores: LikertScores;
    confidence: number | undefined;
    durationMs: number | undefined;
    taskBatchId: string | undefined;
  }> = [];

  // Fetch attention check samples for validation
  const attentionCheckSamples = validateAttentionChecks
    ? await db.query.validationSamples.findMany({
        where: and(
          eq(validationSamples.studyId, studyId),
          eq(validationSamples.isAttentionCheck, true)
        ),
      })
    : [];

  const attentionCheckMap = new Map(
    attentionCheckSamples.map(s => [s.id, s.expectedRatings])
  );

  // Process each row
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    try {
      // Validate required fields
      if (!row.participantId || !row.sampleId) {
        result.errors.push({ row: i + 1, error: 'Missing participantId or sampleId' });
        result.invalidRows++;
        continue;
      }

      // Parse scores
      const scores = parseScores(row);
      if (!scores) {
        result.errors.push({ row: i + 1, error: 'Invalid or missing scores' });
        result.invalidRows++;
        continue;
      }

      // Check for duplicate annotation
      const existing = await db.query.annotationRatings.findFirst({
        where: and(
          eq(annotationRatings.sampleId, row.sampleId),
          eq(annotationRatings.annotatorId, row.participantId)
        ),
      });

      if (existing) {
        result.duplicateAnnotations++;
        continue;
      }

      // Validate attention check if applicable
      let isValid = true;
      let invalidReason: string | undefined;

      if (validateAttentionChecks && attentionCheckMap.has(row.sampleId)) {
        const expected = attentionCheckMap.get(row.sampleId) as Record<string, number>;
        const checkResult = validateAttentionCheck(scores, expected);

        if (!checkResult.passed) {
          isValid = false;
          invalidReason = `Failed attention check: ${checkResult.reason}`;
        }
      }

      annotationInserts.push({
        sampleId: row.sampleId,
        annotatorId: row.participantId,
        platform: 'prolific',
        scores,
        confidence: row.confidence ? parseInt(row.confidence, 10) : undefined,
        durationMs: row.durationMs ? parseInt(row.durationMs, 10) : undefined,
        taskBatchId: batchId,
      });

      seenAnnotators.add(row.participantId);
      result.validRows++;

    } catch (error) {
      result.errors.push({
        row: i + 1,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      result.invalidRows++;
    }
  }

  // Batch insert annotations
  if (annotationInserts.length > 0) {
    await db.insert(annotationRatings).values(annotationInserts);
    result.newAnnotations = annotationInserts.length;
  }

  result.annotatorCount = seenAnnotators.size;

  // Update annotator metrics if requested
  if (updateAnnotatorMetrics) {
    for (const annotatorId of seenAnnotators) {
      await updateAnnotatorQualityMetrics(annotatorId, 'prolific', studyId);
    }
  }

  // Update sample annotation counts
  await updateSampleAnnotationCounts(studyId);

  return result;
}

/**
 * Aggregate ratings for a sample using quality-weighted averaging.
 */
export async function aggregateSampleRatings(
  sampleId: string,
  options: {
    excludeLowQuality?: boolean;
    qualityWeighting?: boolean;
    minAnnotators?: number;
    maxSpreadThreshold?: number;
  } = {}
): Promise<AggregationResult | null> {
  const {
    excludeLowQuality = true,
    qualityWeighting = true,
    minAnnotators = 3,
    maxSpreadThreshold = 2,
  } = options;

  // Fetch all ratings for this sample
  const ratings = await db.query.annotationRatings.findMany({
    where: and(
      eq(annotationRatings.sampleId, sampleId),
      eq(annotationRatings.isValid, true)
    ),
  });

  if (ratings.length === 0) {
    return null;
  }

  // Get annotator quality scores if weighting
  const annotatorQualityMap = new Map<string, number>();

  if (qualityWeighting || excludeLowQuality) {
    const annotatorIds = [...new Set(ratings.map(r => r.annotatorId))];
    const annotatorMetricsData = await db.query.annotatorMetrics.findMany({
      where: inArray(annotatorMetrics.annotatorId, annotatorIds),
    });

    for (const metrics of annotatorMetricsData) {
      // Compute quality score from metrics
      const qualityScore = computeAnnotatorQualityScore(metrics);
      annotatorQualityMap.set(metrics.annotatorId, qualityScore);
    }
  }

  // Filter and weight ratings
  const weightedRatings: WeightedRating[] = [];

  for (const rating of ratings) {
    const quality = annotatorQualityMap.get(rating.annotatorId) ?? 0.5;

    // Exclude low-quality annotators
    if (excludeLowQuality && quality < 0.3) {
      continue;
    }

    const weight = qualityWeighting ? quality : 1;

    weightedRatings.push({
      annotatorId: rating.annotatorId,
      scores: rating.scores as LikertScores,
      weight,
      isValid: rating.isValid ?? true,
    });
  }

  if (weightedRatings.length === 0) {
    return null;
  }

  // Compute weighted aggregates
  const aggregated: AggregatedRatings = {} as AggregatedRatings;
  const disagreementFlags: Dimension[] = [];
  let maxSpread = 0;

  for (const dim of DIMENSIONS) {
    const validScores = weightedRatings
      .map(r => ({ score: r.scores[dim], weight: r.weight }))
      .filter(s => s.score !== null) as Array<{ score: number; weight: number }>;

    if (validScores.length === 0) {
      aggregated[dim] = { mean: 4, std: 0, n: 0 }; // Default neutral
      continue;
    }

    // Weighted mean
    const totalWeight = validScores.reduce((sum, s) => sum + s.weight, 0);
    const weightedSum = validScores.reduce((sum, s) => sum + s.score * s.weight, 0);
    const mean = weightedSum / totalWeight;

    // Standard deviation
    const squaredDiffs = validScores.map(s => Math.pow(s.score - mean, 2) * s.weight);
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / totalWeight;
    const std = Math.sqrt(variance);

    // Check spread
    const scores = validScores.map(s => s.score);
    const spread = Math.max(...scores) - Math.min(...scores);
    maxSpread = Math.max(maxSpread, spread);

    if (spread > maxSpreadThreshold) {
      disagreementFlags.push(dim);
    }

    aggregated[dim] = {
      mean,
      std,
      n: validScores.length,
    };
  }

  // Determine if additional rater needed
  const needsAdditionalRater =
    weightedRatings.length < minAnnotators ||
    disagreementFlags.length > 0;

  return {
    sampleId,
    ratings: aggregated,
    annotatorCount: weightedRatings.length,
    needsAdditionalRater,
    maxSpread,
    disagreementFlags,
  };
}

/**
 * Aggregate all sample ratings for a study and update database.
 */
export async function aggregateStudyRatings(
  studyId: string,
  options: Parameters<typeof aggregateSampleRatings>[1] = {}
): Promise<{
  processed: number;
  updated: number;
  needsMoreRatings: number;
}> {
  const samples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.studyId, studyId),
      eq(validationSamples.isAttentionCheck, false)
    ),
  });

  let processed = 0;
  let updated = 0;
  let needsMoreRatings = 0;

  for (const sample of samples) {
    const aggregation = await aggregateSampleRatings(sample.id, options);
    processed++;

    if (!aggregation) continue;

    // Update sample with aggregated ratings
    await db
      .update(validationSamples)
      .set({
        humanRatings: aggregation.ratings,
        annotationCount: aggregation.annotatorCount,
        needsAdditionalRater: aggregation.needsAdditionalRater,
        annotationStatus: aggregation.needsAdditionalRater ? 'in_progress' : 'completed',
        updatedAt: new Date(),
      })
      .where(eq(validationSamples.id, sample.id));

    updated++;

    if (aggregation.needsAdditionalRater) {
      needsMoreRatings++;
    }
  }

  return { processed, updated, needsMoreRatings };
}

// =============================================================================
// ANNOTATOR QUALITY
// =============================================================================

/**
 * Update quality metrics for an annotator.
 */
export async function updateAnnotatorQualityMetrics(
  annotatorId: string,
  platform: AnnotationPlatform,
  studyId?: string
): Promise<AnnotatorQuality> {
  // Fetch all ratings by this annotator
  const ratings = await db.query.annotationRatings.findMany({
    where: eq(annotationRatings.annotatorId, annotatorId),
  });

  const totalAnnotations = ratings.length;
  const validAnnotations = ratings.filter(r => r.isValid).length;

  // Compute attention check accuracy
  const attentionCheckSampleIds = studyId
    ? (await db.query.validationSamples.findMany({
        where: and(
          eq(validationSamples.studyId, studyId),
          eq(validationSamples.isAttentionCheck, true)
        ),
      })).map(s => s.id)
    : [];

  const attentionCheckRatings = ratings.filter(r =>
    attentionCheckSampleIds.includes(r.sampleId)
  );

  let attentionCheckAccuracy = 1;
  if (attentionCheckRatings.length > 0) {
    const passed = attentionCheckRatings.filter(r => r.isValid).length;
    attentionCheckAccuracy = passed / attentionCheckRatings.length;
  }

  // Compute correlation with gold standard
  const goldStandardCorrelation = await computeGoldStandardCorrelation(annotatorId, studyId);

  // Compute agreement with consensus
  const avgAgreementWithConsensus = await computeConsensusAgreement(annotatorId, studyId);

  // Compute timing metrics
  const durations = ratings
    .map(r => r.durationMs)
    .filter((d): d is number => d !== null);

  const avgDurationMs = durations.length > 0
    ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
    : 0;

  const medianDurationMs = durations.length > 0
    ? durations.sort((a, b) => a - b)[Math.floor(durations.length / 2)]
    : 0;

  // Determine flags
  const isFlagged =
    attentionCheckAccuracy < 0.7 ||
    (goldStandardCorrelation !== null && goldStandardCorrelation < 0.4) ||
    avgDurationMs < 5000; // Less than 5 seconds per sample

  const flagReason = isFlagged
    ? [
        attentionCheckAccuracy < 0.7 && 'Low attention check accuracy',
        goldStandardCorrelation !== null && goldStandardCorrelation < 0.4 && 'Low gold standard correlation',
        avgDurationMs < 5000 && 'Suspiciously fast completion',
      ].filter(Boolean).join('; ')
    : undefined;

  const isBlocked = attentionCheckAccuracy < 0.5 || (goldStandardCorrelation !== null && goldStandardCorrelation < 0.3);

  // Compute overall quality score
  const qualityScore = computeAnnotatorQualityScore({
    attentionCheckAccuracy,
    goldStandardCorrelation,
    avgAgreementWithConsensus,
  });

  const qualityTier = qualityScore >= 0.8 ? 'high'
    : qualityScore >= 0.5 ? 'medium'
    : qualityScore >= 0.3 ? 'low'
    : 'exclude';

  // Upsert annotator metrics
  await db
    .insert(annotatorMetrics)
    .values({
      annotatorId,
      platform,
      totalAnnotations,
      validAnnotations,
      attentionCheckAccuracy,
      goldStandardCorrelation,
      avgAgreementWithConsensus,
      avgDurationMs,
      medianDurationMs,
      isFlagged,
      flagReason,
      isBlocked,
    })
    .onConflictDoUpdate({
      target: annotatorMetrics.annotatorId,
      set: {
        totalAnnotations,
        validAnnotations,
        attentionCheckAccuracy,
        goldStandardCorrelation,
        avgAgreementWithConsensus,
        avgDurationMs,
        medianDurationMs,
        isFlagged,
        flagReason,
        isBlocked,
        updatedAt: new Date(),
      },
    });

  return {
    annotatorId,
    platform,
    totalAnnotations,
    validAnnotations,
    attentionCheckAccuracy,
    goldStandardCorrelation: goldStandardCorrelation ?? 0,
    avgAgreementWithConsensus: avgAgreementWithConsensus ?? 0,
    avgDurationMs,
    medianDurationMs,
    isFlagged,
    flagReason,
    isBlocked,
    qualityScore,
    qualityTier,
  };
}

/**
 * Get all annotator quality metrics for a study.
 */
export async function getStudyAnnotatorQuality(
  studyId: string
): Promise<AnnotatorQuality[]> {
  // Get all annotators who worked on this study
  const studySamples = await db.query.validationSamples.findMany({
    where: eq(validationSamples.studyId, studyId),
    columns: { id: true },
  });

  const sampleIds = studySamples.map(s => s.id);

  const ratings = await db.query.annotationRatings.findMany({
    where: inArray(annotationRatings.sampleId, sampleIds),
  });

  const annotatorIds = [...new Set(ratings.map(r => r.annotatorId))];

  const results: AnnotatorQuality[] = [];
  for (const annotatorId of annotatorIds) {
    const rating = ratings.find(r => r.annotatorId === annotatorId);
    const quality = await updateAnnotatorQualityMetrics(
      annotatorId,
      rating?.platform as AnnotationPlatform ?? 'prolific',
      studyId
    );
    results.push(quality);
  }

  return results;
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

function parseCSV(csvString: string): ProlificImportRow[] {
  const lines = csvString.trim().split('\n');
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  const rows: ProlificImportRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    const row: Record<string, string> = {};

    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = values[j] ?? '';
    }

    // Map to expected format
    rows.push({
      participantId: row['participant_id'] ?? row['participantid'] ?? row['prolific_pid'] ?? '',
      sampleId: row['sample_id'] ?? row['sampleid'] ?? '',
      ...row,
    });
  }

  return rows;
}

function parseCSVLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
}

function parseScores(row: ProlificImportRow): LikertScores | null {
  const scores: Partial<LikertScores> = {};

  for (const dim of DIMENSIONS) {
    // Try various column name formats
    const rawValue =
      row[dim] ??
      row[`${dim}_rating`] ??
      row[dim.toLowerCase()] ??
      row[`${dim.toLowerCase()}_rating`];

    if (rawValue === undefined || rawValue === '') {
      scores[dim] = null; // Cannot determine
    } else {
      const parsed = parseInt(rawValue, 10);
      if (isNaN(parsed) || parsed < 1 || parsed > 7) {
        return null; // Invalid score
      }
      scores[dim] = parsed;
    }
  }

  return scores as LikertScores;
}

function validateAttentionCheck(
  scores: LikertScores,
  expected: Record<string, number>
): { passed: boolean; reason?: string } {
  const tolerance = 2; // Allow 2 points of difference

  for (const [dim, expectedValue] of Object.entries(expected)) {
    const actual = scores[dim as Dimension];

    if (actual === null) {
      return { passed: false, reason: `No rating for ${dim}` };
    }

    if (Math.abs(actual - expectedValue) > tolerance) {
      return {
        passed: false,
        reason: `${dim}: expected ~${expectedValue}, got ${actual}`,
      };
    }
  }

  return { passed: true };
}

async function updateSampleAnnotationCounts(studyId: string): Promise<void> {
  // Use raw SQL for efficient batch update
  await db.execute(sql`
    UPDATE validation_samples vs
    SET
      annotation_count = (
        SELECT COUNT(*)
        FROM annotation_ratings ar
        WHERE ar.sample_id = vs.id AND ar.is_valid = true
      ),
      updated_at = NOW()
    WHERE vs.study_id = ${studyId}
  `);
}

function computeAnnotatorQualityScore(metrics: {
  attentionCheckAccuracy?: number | null;
  goldStandardCorrelation?: number | null;
  avgAgreementWithConsensus?: number | null;
}): number {
  const weights = {
    attentionCheck: 0.3,
    goldStandard: 0.4,
    consensus: 0.3,
  };

  let score = 0;
  let totalWeight = 0;

  if (metrics.attentionCheckAccuracy !== null && metrics.attentionCheckAccuracy !== undefined) {
    score += metrics.attentionCheckAccuracy * weights.attentionCheck;
    totalWeight += weights.attentionCheck;
  }

  if (metrics.goldStandardCorrelation !== null && metrics.goldStandardCorrelation !== undefined) {
    // Convert correlation (-1 to 1) to score (0 to 1)
    const normalizedCorr = (metrics.goldStandardCorrelation + 1) / 2;
    score += normalizedCorr * weights.goldStandard;
    totalWeight += weights.goldStandard;
  }

  if (metrics.avgAgreementWithConsensus !== null && metrics.avgAgreementWithConsensus !== undefined) {
    score += metrics.avgAgreementWithConsensus * weights.consensus;
    totalWeight += weights.consensus;
  }

  return totalWeight > 0 ? score / totalWeight : 0.5;
}

async function computeGoldStandardCorrelation(
  annotatorId: string,
  studyId?: string
): Promise<number | null> {
  // Get gold standard samples with expert ratings
  const goldStandardSamples = await db.query.validationSamples.findMany({
    where: and(
      eq(validationSamples.isGoldStandard, true),
      studyId ? eq(validationSamples.studyId, studyId) : undefined
    ),
  });

  if (goldStandardSamples.length === 0) {
    return null;
  }

  // Get annotator's ratings for these samples
  const sampleIds = goldStandardSamples.map(s => s.id);
  const annotatorRatings = await db.query.annotationRatings.findMany({
    where: and(
      eq(annotationRatings.annotatorId, annotatorId),
      inArray(annotationRatings.sampleId, sampleIds)
    ),
  });

  if (annotatorRatings.length === 0) {
    return null;
  }

  // Compute correlation with expert (human) ratings
  const pairs: Array<{ annotator: number; expert: number }> = [];

  for (const rating of annotatorRatings) {
    const sample = goldStandardSamples.find(s => s.id === rating.sampleId);
    if (!sample?.humanRatings) continue;

    const scores = rating.scores as LikertScores;
    const expertRatings = sample.humanRatings as AggregatedRatings;

    for (const dim of DIMENSIONS) {
      if (scores[dim] !== null && expertRatings[dim]) {
        pairs.push({
          annotator: scores[dim]!,
          expert: expertRatings[dim].mean,
        });
      }
    }
  }

  if (pairs.length < 3) {
    return null;
  }

  return computePearsonCorrelation(
    pairs.map(p => p.annotator),
    pairs.map(p => p.expert)
  );
}

async function computeConsensusAgreement(
  annotatorId: string,
  studyId?: string
): Promise<number | null> {
  // Get samples with aggregated ratings
  const samples = await db.query.validationSamples.findMany({
    where: and(
      studyId ? eq(validationSamples.studyId, studyId) : undefined,
      sql`${validationSamples.humanRatings} IS NOT NULL`
    ),
  });

  if (samples.length === 0) {
    return null;
  }

  // Get annotator's ratings
  const sampleIds = samples.map(s => s.id);
  const annotatorRatings = await db.query.annotationRatings.findMany({
    where: and(
      eq(annotationRatings.annotatorId, annotatorId),
      inArray(annotationRatings.sampleId, sampleIds)
    ),
  });

  if (annotatorRatings.length === 0) {
    return null;
  }

  // Compute correlation with consensus
  const pairs: Array<{ annotator: number; consensus: number }> = [];

  for (const rating of annotatorRatings) {
    const sample = samples.find(s => s.id === rating.sampleId);
    if (!sample?.humanRatings) continue;

    const scores = rating.scores as LikertScores;
    const consensusRatings = sample.humanRatings as AggregatedRatings;

    for (const dim of DIMENSIONS) {
      if (scores[dim] !== null && consensusRatings[dim]) {
        pairs.push({
          annotator: scores[dim]!,
          consensus: consensusRatings[dim].mean,
        });
      }
    }
  }

  if (pairs.length < 3) {
    return null;
  }

  const correlation = computePearsonCorrelation(
    pairs.map(p => p.annotator),
    pairs.map(p => p.consensus)
  );

  // Convert to 0-1 scale
  return (correlation + 1) / 2;
}

function computePearsonCorrelation(x: number[], y: number[]): number {
  const n = x.length;
  if (n !== y.length || n === 0) return 0;

  const meanX = x.reduce((a, b) => a + b, 0) / n;
  const meanY = y.reduce((a, b) => a + b, 0) / n;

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
  if (denom === 0) return 0;

  return sumXY / denom;
}
