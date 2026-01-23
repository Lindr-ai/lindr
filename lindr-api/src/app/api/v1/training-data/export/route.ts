import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { evalResults, evalRuns } from '@/db/schema';
import { eq, and, inArray, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { embed } from '@/lib/analysis/embedding-signal';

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

const CONFIDENCE_LEVELS = ['low', 'medium', 'high'] as const;

const exportQuerySchema = z.object({
  minConfidence: z.enum(CONFIDENCE_LEVELS).optional().default('medium'),
  personaIds: z.string().optional(),
  projectId: z.string().uuid().optional(),
  includeEmbeddings: z.coerce.boolean().optional().default(false),
  format: z.enum(['json', 'jsonl']).optional().default('json'),
  limit: z.coerce.number().min(1).max(100000).optional().default(10000),
});

interface TrainingSample {
  id: string;
  text: string;
  embedding?: number[];
  scores: number[];
  confidence: string;
  evalRunId: string;
}

interface TrainingDataExport {
  version: string;
  embeddingModel: string;
  embeddingDim: number;
  outputDim: number;
  dimensions: readonly string[];
  exportedAt: string;
  totalSamples: number;
  samples: TrainingSample[];
}

/**
 * Convert 0-100 scale scores to 0-1 scale.
 */
function normalizeScoresToZeroOne(scores: Record<string, number> | null): number[] {
  if (!scores) {
    return DIMENSIONS.map(() => 0.5);
  }
  return DIMENSIONS.map((dim) => {
    const score = scores[dim];
    if (score === undefined || score === null) return 0.5;
    return score / 100;
  });
}

/**
 * Filter confidence level.
 * Returns true if sample confidence meets minimum requirement.
 */
function meetsConfidenceThreshold(
  sampleConfidence: string | null,
  minConfidence: 'low' | 'medium' | 'high'
): boolean {
  const levels: Record<string, number> = { low: 1, medium: 2, high: 3 };
  const sampleLevel = levels[sampleConfidence || 'low'] || 1;
  const minLevel = levels[minConfidence];
  return sampleLevel >= minLevel;
}

/**
 * GET /api/v1/training-data/export
 *
 * Export training data from evaluation results for classifier training.
 * Returns labeled samples with text and personality scores.
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Parse query parameters
    const { searchParams } = new URL(request.url);
    const params = exportQuerySchema.parse({
      minConfidence: searchParams.get('minConfidence') || undefined,
      personaIds: searchParams.get('personaIds') || undefined,
      projectId: searchParams.get('projectId') || undefined,
      includeEmbeddings: searchParams.get('includeEmbeddings') || undefined,
      format: searchParams.get('format') || undefined,
      limit: searchParams.get('limit') || undefined,
    });

    // Build filters for eval runs
    const evalRunFilters = [eq(evalRuns.orgId, orgId), eq(evalRuns.status, 'completed')];

    if (params.projectId) {
      evalRunFilters.push(eq(evalRuns.projectId, params.projectId));
    }

    if (params.personaIds) {
      const personaIdList = params.personaIds.split(',').filter(Boolean);
      if (personaIdList.length > 0) {
        evalRunFilters.push(inArray(evalRuns.personaId, personaIdList));
      }
    }

    // Get completed eval runs for this org
    const runs = await db.query.evalRuns.findMany({
      where: and(...evalRunFilters),
      columns: { id: true },
    });

    if (runs.length === 0) {
      const exportData: TrainingDataExport = {
        version: '1.0',
        embeddingModel: 'Xenova/all-MiniLM-L6-v2',
        embeddingDim: 384,
        outputDim: 10,
        dimensions: DIMENSIONS,
        exportedAt: new Date().toISOString(),
        totalSamples: 0,
        samples: [],
      };
      const response = NextResponse.json(exportData);
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    const evalRunIds = runs.map((r) => r.id);

    // Query eval results from those runs
    const results = await db.query.evalResults.findMany({
      where: and(
        inArray(evalResults.evalRunId, evalRunIds),
        sql`${evalResults.responseContent} IS NOT NULL`,
        sql`${evalResults.scores} IS NOT NULL`
      ),
      limit: params.limit,
      columns: {
        id: true,
        evalRunId: true,
        responseContent: true,
        scores: true,
        overallConfidence: true,
      },
    });

    // Filter by confidence and transform to training format
    const samples: TrainingSample[] = [];

    for (const result of results) {
      if (!meetsConfidenceThreshold(result.overallConfidence, params.minConfidence)) {
        continue;
      }

      if (!result.responseContent || result.responseContent.trim().length === 0) {
        continue;
      }

      const sample: TrainingSample = {
        id: result.id,
        text: result.responseContent,
        scores: normalizeScoresToZeroOne(result.scores),
        confidence: result.overallConfidence || 'low',
        evalRunId: result.evalRunId,
      };

      // Optionally compute embeddings
      if (params.includeEmbeddings) {
        try {
          sample.embedding = await embed(result.responseContent);
        } catch (embeddingError) {
          console.error(`Failed to compute embedding for sample ${result.id}:`, embeddingError);
          // Skip samples that fail embedding
          continue;
        }
      }

      samples.push(sample);
    }

    const exportData: TrainingDataExport = {
      version: '1.0',
      embeddingModel: 'Xenova/all-MiniLM-L6-v2',
      embeddingDim: 384,
      outputDim: 10,
      dimensions: DIMENSIONS,
      exportedAt: new Date().toISOString(),
      totalSamples: samples.length,
      samples,
    };

    // Return as JSONL if requested
    if (params.format === 'jsonl') {
      const lines = samples.map((s) => JSON.stringify(s)).join('\n');
      const response = new NextResponse(lines, {
        headers: {
          'Content-Type': 'application/x-ndjson',
          'Content-Disposition': 'attachment; filename="training-data.jsonl"',
        },
      });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    const response = NextResponse.json(exportData);
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error exporting training data:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
