import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { researchExperiments, researchSamples } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import { computeExperimentAnalytics } from '@/lib/research/analytics';

const updateExperimentSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().optional(),
  status: z.enum(['draft', 'running', 'paused', 'completed', 'failed']).optional(),
});

// GET /api/v1/research/[id] - Get experiment details
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const includeAnalytics = searchParams.get('includeAnalytics') === 'true';
    const includeSamples = searchParams.get('includeSamples') === 'true';
    const sampleLimit = parseInt(searchParams.get('sampleLimit') ?? '100', 10);

    const experiment = await db.query.researchExperiments.findFirst({
      where: eq(researchExperiments.id, id),
    });

    if (!experiment) {
      return NextResponse.json({ error: 'Experiment not found' }, { status: 404 });
    }

    let samples: typeof researchSamples.$inferSelect[] = [];
    if (includeSamples) {
      samples = await db.query.researchSamples.findMany({
        where: eq(researchSamples.experimentId, id),
        orderBy: (researchSamples, { desc }) => [desc(researchSamples.createdAt)],
        limit: sampleLimit,
      });
    }

    let analytics = null;
    if (includeAnalytics) {
      analytics = await computeExperimentAnalytics(id);
    }

    const response = NextResponse.json({
      experiment,
      samples: includeSamples ? samples : undefined,
      analytics: includeAnalytics ? analytics : undefined,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching research experiment:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// PATCH /api/v1/research/[id] - Update experiment
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const experiment = await db.query.researchExperiments.findFirst({
      where: eq(researchExperiments.id, id),
    });

    if (!experiment) {
      return NextResponse.json({ error: 'Experiment not found' }, { status: 404 });
    }

    const body = await request.json();
    const validated = updateExperimentSchema.parse(body);

    const [updated] = await db
      .update(researchExperiments)
      .set({
        ...validated,
        updatedAt: new Date(),
      })
      .where(eq(researchExperiments.id, id))
      .returning();

    const response = NextResponse.json({ experiment: updated });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation error', details: error.issues }, { status: 400 });
    }
    console.error('Error updating research experiment:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// DELETE /api/v1/research/[id] - Delete experiment and all samples
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const experiment = await db.query.researchExperiments.findFirst({
      where: eq(researchExperiments.id, id),
    });

    if (!experiment) {
      return NextResponse.json({ error: 'Experiment not found' }, { status: 404 });
    }

    // Don't allow deleting running experiments
    if (experiment.status === 'running') {
      return NextResponse.json(
        { error: 'Cannot delete a running experiment. Pause it first.' },
        { status: 400 }
      );
    }

    // Delete samples first (foreign key constraint)
    await db.delete(researchSamples).where(eq(researchSamples.experimentId, id));

    // Delete experiment
    await db.delete(researchExperiments).where(eq(researchExperiments.id, id));

    const response = NextResponse.json({ success: true });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error deleting research experiment:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
