import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { evalRuns, personas, evalDatasets } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { z } from 'zod';
import { enforceEvalLimit } from '@/lib/billing/enforce';
import { recordEvalRun } from '@/lib/billing/usage';
import { PlanLimitError } from '@/lib/errors';

const createEvalRunSchema = z.object({
  name: z.string().min(1).max(100),
  personaId: z.string().uuid(),
  datasetId: z.string().uuid().optional(),
  checkpointId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  modelName: z.string().optional(),
});

// GET /api/v1/evals - List all eval runs for the organization
export async function GET(request: NextRequest) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');
    const personaId = searchParams.get('personaId');
    const status = searchParams.get('status');

    const filters = [eq(evalRuns.orgId, orgId)];
    if (projectId) {
      filters.push(eq(evalRuns.projectId, projectId));
    }
    if (personaId) {
      filters.push(eq(evalRuns.personaId, personaId));
    }
    if (status) {
      filters.push(eq(evalRuns.status, status));
    }

    const runs = await db.query.evalRuns.findMany({
      where: and(...filters),
      orderBy: (evalRuns, { desc }) => [desc(evalRuns.createdAt)],
    });

    const response = NextResponse.json({ evalRuns: runs });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching eval runs:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/v1/evals - Create a new eval run (without running it)
export async function POST(request: NextRequest) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Enforce eval limit before creating
    await enforceEvalLimit(orgId);

    const body = await request.json();
    const validated = createEvalRunSchema.parse(body);

    // Verify persona exists and belongs to org
    const persona = await db.query.personas.findFirst({
      where: and(
        eq(personas.id, validated.personaId),
        eq(personas.orgId, orgId)
      ),
    });

    if (!persona) {
      return NextResponse.json(
        { error: 'Persona not found' },
        { status: 404 }
      );
    }

    // Verify dataset if provided
    if (validated.datasetId) {
      const dataset = await db.query.evalDatasets.findFirst({
        where: and(
          eq(evalDatasets.id, validated.datasetId),
          eq(evalDatasets.orgId, orgId)
        ),
      });

      if (!dataset) {
        return NextResponse.json(
          { error: 'Dataset not found' },
          { status: 404 }
        );
      }
    }

    const [newRun] = await db
      .insert(evalRuns)
      .values({
        orgId,
        personaId: validated.personaId,
        datasetId: validated.datasetId,
        checkpointId: validated.checkpointId,
        projectId: validated.projectId,
        name: validated.name,
        modelName: validated.modelName,
        status: 'pending',
      })
      .returning();

    // Record eval run for usage tracking (non-blocking)
    recordEvalRun(orgId).catch(() => {});

    const response = NextResponse.json({ evalRun: newRun }, { status: 201 });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(error.toJSON(), { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error creating eval run:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
