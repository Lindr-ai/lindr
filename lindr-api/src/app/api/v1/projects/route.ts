import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { projects } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import { enforceProjectLimit } from '@/lib/billing/enforce';
import { PlanLimitError } from '@/lib/errors';

const createProjectSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});

// GET /api/v1/projects - List all projects for the organization
export async function GET(request: NextRequest) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const projectList = await db.query.projects.findMany({
      where: eq(projects.orgId, orgId),
      orderBy: [desc(projects.createdAt)],
    });

    const response = NextResponse.json({ projects: projectList });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching projects:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/v1/projects - Create a new project
export async function POST(request: NextRequest) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Enforce project limit before creating
    await enforceProjectLimit(orgId);

    const body = await request.json();
    const validated = createProjectSchema.parse(body);

    const [newProject] = await db
      .insert(projects)
      .values({
        orgId,
        name: validated.name,
        description: validated.description,
      })
      .returning();

    const response = NextResponse.json({ project: newProject }, { status: 201 });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(error.toJSON(), { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation error', details: error.issues }, { status: 400 });
    }
    console.error('Error creating project:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
