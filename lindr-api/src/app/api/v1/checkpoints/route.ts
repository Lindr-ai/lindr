import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { modelCheckpoints } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { z } from 'zod';

const createCheckpointSchema = z.object({
  name: z.string().min(1).max(100),
  provider: z.enum(['openai', 'anthropic', 'google', 'meta', 'mistral', 'cohere', 'huggingface', 'azure', 'self-hosted', 'other']).optional(),
  modelBase: z.string().min(1).max(200), // Increased for HuggingFace model IDs like "meta-llama/Llama-3.1-70B-Instruct"
  trainingMethod: z.enum(['lora', 'full', 'dpo', 'rlhf', 'other']).optional(),
  trainingConfig: z.record(z.string(), z.unknown()).optional(),
  projectId: z.string().uuid().optional(),
  notes: z.string().max(1000).optional(),
});

// GET /api/v1/checkpoints - List all model checkpoints for the organization
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');
    const modelBase = searchParams.get('modelBase');

    const filters = [eq(modelCheckpoints.orgId, orgId)];
    if (projectId) {
      filters.push(eq(modelCheckpoints.projectId, projectId));
    }
    if (modelBase) {
      filters.push(eq(modelCheckpoints.modelBase, modelBase));
    }

    const checkpoints = await db.query.modelCheckpoints.findMany({
      where: and(...filters),
      orderBy: (modelCheckpoints, { desc }) => [desc(modelCheckpoints.createdAt)],
    });

    const response = NextResponse.json({ checkpoints });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching checkpoints:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/v1/checkpoints - Register a new model checkpoint
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const body = await request.json();
    const validated = createCheckpointSchema.parse(body);

    const [newCheckpoint] = await db
      .insert(modelCheckpoints)
      .values({
        orgId: orgId,
        projectId: validated.projectId,
        name: validated.name,
        provider: validated.provider,
        modelBase: validated.modelBase,
        trainingMethod: validated.trainingMethod,
        trainingConfig: validated.trainingConfig,
        notes: validated.notes,
      })
      .returning();

    const response = NextResponse.json({ checkpoint: newCheckpoint }, { status: 201 });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error creating checkpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
