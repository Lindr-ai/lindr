import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { evalDatasets } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { z } from 'zod';

const promptSchema = z.object({
  id: z.string().min(1),
  messages: z.array(z.object({
    role: z.string(),
    content: z.string(),
  })).min(1),
  category: z.string().optional(),
});

const createDatasetSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  projectId: z.string().uuid().optional(),
  prompts: z.array(promptSchema).min(1).max(10000),
});

// GET /api/v1/datasets - List all datasets for the organization
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');

    const filters = [eq(evalDatasets.orgId, orgId)];
    if (projectId) {
      filters.push(eq(evalDatasets.projectId, projectId));
    }

    const datasets = await db.query.evalDatasets.findMany({
      where: and(...filters),
      orderBy: (evalDatasets, { desc }) => [desc(evalDatasets.createdAt)],
      columns: {
        id: true,
        name: true,
        description: true,
        projectId: true,
        promptCount: true,
        createdAt: true,
        updatedAt: true,
        // Exclude prompts for list view (can be large)
      },
    });

    const response = NextResponse.json({ datasets });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching datasets:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/v1/datasets - Create a new dataset
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const body = await request.json();
    const validated = createDatasetSchema.parse(body);

    const [newDataset] = await db
      .insert(evalDatasets)
      .values({
        orgId: orgId,
        projectId: validated.projectId,
        name: validated.name,
        description: validated.description,
        prompts: validated.prompts,
        promptCount: validated.prompts.length,
      })
      .returning();

    const response = NextResponse.json({ dataset: newDataset }, { status: 201 });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error creating dataset:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
