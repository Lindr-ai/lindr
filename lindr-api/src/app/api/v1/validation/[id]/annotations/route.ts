/**
 * Validation Annotations API
 *
 * GET /api/v1/validation/[id]/annotations - Export for annotation platform
 * POST /api/v1/validation/[id]/annotations - Import annotations
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { validationStudies, validationSamples, annotationRatings } from '@/db/schema';
import { eq, and, count } from 'drizzle-orm';
import {
  generateProlificBatch,
  exportBatchToCSV,
  exportBatchMetadata,
  generateAnnotationInstructions,
  generateGoldStandardSamples,
} from '@/lib/validation/annotation-export';
import {
  importProlificAnnotations,
  aggregateStudyRatings,
  getStudyAnnotatorQuality,
} from '@/lib/validation/annotation-import';
import type { AnnotationPlatform } from '@/lib/validation/types';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// =============================================================================
// GET - Export for Annotation
// =============================================================================

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') ?? 'batch';
    const maxSamples = parseInt(searchParams.get('maxSamples') ?? '10000', 10);

    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!study) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    switch (format) {
      case 'batch': {
        // Generate annotation batch
        const batch = await generateProlificBatch(id, {
          maxSamplesPerBatch: maxSamples,
          includeAttentionChecks: true,
          includeDuplicates: true,
          shuffleSamples: true,
        });

        return NextResponse.json(batch);
      }

      case 'csv': {
        // Export as CSV
        const batch = await generateProlificBatch(id, {
          maxSamplesPerBatch: maxSamples,
          includeAttentionChecks: true,
          includeDuplicates: true,
          shuffleSamples: true,
        });

        const csv = exportBatchToCSV(batch);

        return new NextResponse(csv, {
          headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition': `attachment; filename="validation_${id}_batch.csv"`,
          },
        });
      }

      case 'metadata': {
        // Export batch metadata
        const batch = await generateProlificBatch(id, {
          maxSamplesPerBatch: maxSamples,
        });

        const metadata = exportBatchMetadata(batch);

        return new NextResponse(metadata, {
          headers: {
            'Content-Type': 'application/json',
            'Content-Disposition': `attachment; filename="validation_${id}_metadata.json"`,
          },
        });
      }

      case 'instructions': {
        // Export annotation instructions
        const instructions = generateAnnotationInstructions();

        return new NextResponse(instructions, {
          headers: {
            'Content-Type': 'text/markdown',
            'Content-Disposition': `attachment; filename="annotation_instructions.md"`,
          },
        });
      }

      case 'gold_standard': {
        // Generate gold standard samples
        const goldCount = parseInt(searchParams.get('count') ?? '100', 10);
        const goldIds = await generateGoldStandardSamples(id, goldCount);

        return NextResponse.json({
          generated: goldIds.length,
          sampleIds: goldIds,
        });
      }

      case 'annotators': {
        // Get annotator quality metrics
        const annotators = await getStudyAnnotatorQuality(id);

        return NextResponse.json({
          total: annotators.length,
          annotators,
          summary: {
            highQuality: annotators.filter(a => a.qualityTier === 'high').length,
            mediumQuality: annotators.filter(a => a.qualityTier === 'medium').length,
            lowQuality: annotators.filter(a => a.qualityTier === 'low').length,
            excluded: annotators.filter(a => a.qualityTier === 'exclude').length,
            flagged: annotators.filter(a => a.isFlagged).length,
            blocked: annotators.filter(a => a.isBlocked).length,
          },
        });
      }

      default:
        return NextResponse.json(
          { error: `Unknown format: ${format}` },
          { status: 400 }
        );
    }
  } catch (error) {
    console.error('Error exporting annotations:', error);
    return NextResponse.json(
      { error: 'Failed to export annotations' },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST - Import Annotations
// =============================================================================

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const contentType = request.headers.get('content-type') ?? '';

    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!study) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    let data: string | object[];
    let platform: AnnotationPlatform = 'prolific';
    let batchId: string | undefined;
    let aggregate = true;

    if (contentType.includes('text/csv')) {
      // Direct CSV upload
      data = await request.text();
    } else if (contentType.includes('application/json')) {
      // JSON upload
      const body = await request.json();
      data = body.data;
      platform = body.platform ?? 'prolific';
      batchId = body.batchId;
      aggregate = body.aggregate !== false;
    } else if (contentType.includes('multipart/form-data')) {
      // Form data with file
      const formData = await request.formData();
      const file = formData.get('file') as File | null;

      if (!file) {
        return NextResponse.json(
          { error: 'No file provided' },
          { status: 400 }
        );
      }

      data = await file.text();
      platform = (formData.get('platform') as AnnotationPlatform) ?? 'prolific';
      batchId = formData.get('batchId') as string | undefined;
      aggregate = formData.get('aggregate') !== 'false';
    } else {
      return NextResponse.json(
        { error: 'Unsupported content type' },
        { status: 400 }
      );
    }

    // Import annotations
    const importResult = await importProlificAnnotations(id, data as string, {
      batchId,
      validateAttentionChecks: true,
      updateAnnotatorMetrics: true,
    });

    // Aggregate ratings if requested
    let aggregationResult = null;
    if (aggregate && importResult.newAnnotations > 0) {
      aggregationResult = await aggregateStudyRatings(id, {
        excludeLowQuality: true,
        qualityWeighting: true,
      });
    }

    // Update study progress
    const [currentStats] = await db
      .select({ count: count() })
      .from(annotationRatings)
      .innerJoin(
        validationSamples,
        eq(annotationRatings.sampleId, validationSamples.id)
      )
      .where(eq(validationSamples.studyId, id));

    const [annotatedStats] = await db
      .select({ count: count() })
      .from(validationSamples)
      .where(
        and(
          eq(validationSamples.studyId, id),
          eq(validationSamples.annotationStatus, 'completed')
        )
      );

    await db
      .update(validationStudies)
      .set({
        progress: {
          ...(study.progress as object ?? {}),
          annotationsReceived: currentStats?.count ?? 0,
          samplesAnnotated: annotatedStats?.count ?? 0,
        },
        updatedAt: new Date(),
      })
      .where(eq(validationStudies.id, id));

    return NextResponse.json({
      import: importResult,
      aggregation: aggregationResult,
    });
  } catch (error) {
    console.error('Error importing annotations:', error);
    return NextResponse.json(
      { error: 'Failed to import annotations' },
      { status: 500 }
    );
  }
}
