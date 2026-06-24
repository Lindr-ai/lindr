/**
 * Validation Study API - Single Study Operations
 *
 * GET /api/v1/validation/[id] - Get study details
 * PATCH /api/v1/validation/[id] - Update study
 * DELETE /api/v1/validation/[id] - Delete study
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { validationStudies, validationSamples, annotationRatings } from '@/db/schema';
import { eq, count, and, isNotNull } from 'drizzle-orm';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// =============================================================================
// GET - Get Study Details
// =============================================================================

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const includeSamples = searchParams.get('includeSamples') === 'true';
    const includeStats = searchParams.get('includeStats') !== 'false';

    // Fetch study
    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!study) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    const response: Record<string, unknown> = { ...study };

    // Include statistics
    if (includeStats) {
      const [sampleStats] = await db
        .select({
          total: count(),
        })
        .from(validationSamples)
        .where(eq(validationSamples.studyId, id));

      const [annotatedStats] = await db
        .select({
          total: count(),
        })
        .from(validationSamples)
        .where(
          and(
            eq(validationSamples.studyId, id),
            isNotNull(validationSamples.humanRatings)
          )
        );

      const [annotationStats] = await db
        .select({
          total: count(),
        })
        .from(annotationRatings)
        .innerJoin(
          validationSamples,
          eq(annotationRatings.sampleId, validationSamples.id)
        )
        .where(eq(validationSamples.studyId, id));

      // Source breakdown
      const sourceBreakdown = await db
        .select({
          source: validationSamples.textSource,
          count: count(),
        })
        .from(validationSamples)
        .where(eq(validationSamples.studyId, id))
        .groupBy(validationSamples.textSource);

      // Annotation status breakdown
      const statusBreakdown = await db
        .select({
          status: validationSamples.annotationStatus,
          count: count(),
        })
        .from(validationSamples)
        .where(eq(validationSamples.studyId, id))
        .groupBy(validationSamples.annotationStatus);

      response.stats = {
        totalSamples: sampleStats?.total ?? 0,
        annotatedSamples: annotatedStats?.total ?? 0,
        totalAnnotations: annotationStats?.total ?? 0,
        bySource: Object.fromEntries(
          sourceBreakdown.map(s => [s.source ?? 'unknown', s.count])
        ),
        byStatus: Object.fromEntries(
          statusBreakdown.map(s => [s.status ?? 'unknown', s.count])
        ),
      };
    }

    // Include samples if requested
    if (includeSamples) {
      const samples = await db.query.validationSamples.findMany({
        where: eq(validationSamples.studyId, id),
        limit: 1000,
      });
      response.samples = samples;
    }

    return NextResponse.json(response);
  } catch (error) {
    console.error('Error fetching validation study:', error);
    return NextResponse.json(
      { error: 'Failed to fetch validation study' },
      { status: 500 }
    );
  }
}

// =============================================================================
// PATCH - Update Study
// =============================================================================

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Check study exists
    const existing = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!existing) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    // Build update object
    const updates: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (body.name !== undefined) {
      updates.name = body.name;
    }
    if (body.description !== undefined) {
      updates.description = body.description;
    }
    if (body.status !== undefined) {
      updates.status = body.status;
    }
    if (body.config !== undefined) {
      updates.config = body.config;
    }
    if (body.progress !== undefined) {
      updates.progress = body.progress;
    }
    if (body.results !== undefined) {
      updates.results = body.results;
    }

    const [updated] = await db
      .update(validationStudies)
      .set(updates)
      .where(eq(validationStudies.id, id))
      .returning();

    return NextResponse.json(updated);
  } catch (error) {
    console.error('Error updating validation study:', error);
    return NextResponse.json(
      { error: 'Failed to update validation study' },
      { status: 500 }
    );
  }
}

// =============================================================================
// DELETE - Delete Study
// =============================================================================

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    // Check study exists
    const existing = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!existing) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    // Don't allow deleting running studies
    if (existing.status === 'sampling' || existing.status === 'annotating') {
      return NextResponse.json(
        { error: 'Cannot delete a study that is in progress' },
        { status: 400 }
      );
    }

    // Delete study (cascade will handle samples and ratings)
    await db
      .delete(validationStudies)
      .where(eq(validationStudies.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting validation study:', error);
    return NextResponse.json(
      { error: 'Failed to delete validation study' },
      { status: 500 }
    );
  }
}
