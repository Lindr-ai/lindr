import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { personas } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { enforcePersonaLimit } from '@/lib/billing/enforce';
import { logResourceCreated, logPlanLimitExceeded } from '@/lib/audit';

const dimensionsSchema = z.object({
  openness: z.number().min(0).max(100),
  conscientiousness: z.number().min(0).max(100),
  extraversion: z.number().min(0).max(100),
  agreeableness: z.number().min(0).max(100),
  neuroticism: z.number().min(0).max(100),
  assertiveness: z.number().min(0).max(100),
  ambition: z.number().min(0).max(100),
  resilience: z.number().min(0).max(100),
  integrity: z.number().min(0).max(100),
  curiosity: z.number().min(0).max(100),
});

const createPersonaSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  projectId: z.string().uuid().optional(),
  dimensions: dimensionsSchema,
  tolerances: z.object({
    global: z.number().min(0).max(100).optional(),
    openness: z.number().min(0).max(100).optional(),
    conscientiousness: z.number().min(0).max(100).optional(),
    extraversion: z.number().min(0).max(100).optional(),
    agreeableness: z.number().min(0).max(100).optional(),
    neuroticism: z.number().min(0).max(100).optional(),
    assertiveness: z.number().min(0).max(100).optional(),
    ambition: z.number().min(0).max(100).optional(),
    resilience: z.number().min(0).max(100).optional(),
    integrity: z.number().min(0).max(100).optional(),
    curiosity: z.number().min(0).max(100).optional(),
  }).optional(),
});

// GET /api/v1/personas - List all personas for the organization
export async function GET(request: NextRequest) {
  try {
    // Auth + rate limiting
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');

    const filters = [eq(personas.orgId, orgId)];
    if (projectId) {
      filters.push(eq(personas.projectId, projectId));
    }

    const personaList = await db.query.personas.findMany({
      where: and(...filters),
      orderBy: (personas, { desc }) => [desc(personas.createdAt)],
    });

    const response = NextResponse.json({ personas: personaList });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching personas:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/v1/personas - Create a new persona
export async function POST(request: NextRequest) {
  try {
    // Auth + rate limiting
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Enforce persona limit based on plan
    await enforcePersonaLimit(orgId);

    const body = await request.json();
    const validated = createPersonaSchema.parse(body);

    const normalizedDimensions = validated.dimensions;

    const normalizedTolerances = validated.tolerances
      ? Object.fromEntries(
          Object.entries(validated.tolerances).map(([key, value]) => [
            key,
            typeof value === 'number' ? value : undefined,
          ])
        )
      : { global: 15 }; // Default 15% tolerance

    const [newPersona] = await db
      .insert(personas)
      .values({
        orgId,
        projectId: validated.projectId,
        name: validated.name,
        description: validated.description,
        dimensions: normalizedDimensions as any,
        tolerances: normalizedTolerances as any,
      })
      .returning();

    // Audit log the creation
    logResourceCreated(request, orgId, authResult.session.userId, 'personas', newPersona.id, {
      name: newPersona.name,
      description: newPersona.description,
      projectId: newPersona.projectId,
    });

    const response = NextResponse.json({ persona: newPersona }, { status: 201 });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    // Handle plan limit errors
    if (error instanceof Error && error.name === 'PlanLimitError') {
      return NextResponse.json(
        { error: error.message, code: 'PLAN_LIMIT_EXCEEDED' },
        { status: 403 }
      );
    }
    console.error('Error creating persona:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
