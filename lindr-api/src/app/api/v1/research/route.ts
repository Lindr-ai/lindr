import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { researchExperiments } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';
import { z } from 'zod';

const createExperimentSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  config: z.object({
    models: z.array(
      z.object({
        provider: z.enum(['openai', 'anthropic', 'google', 'together', 'replicate']),
        model: z.string(),
        displayName: z.string().optional(),
        apiKeyEnvVar: z.string().optional(),
      })
    ),
    variables: z.object({
      temperatures: z.array(z.number()).optional(),
      systemPrompts: z
        .array(
          z.object({
            name: z.string(),
            content: z.string().nullable(),
          })
        )
        .optional(),
      contextLengths: z
        .array(
          z.object({
            name: z.string(),
            turns: z.number(),
          })
        )
        .optional(),
      topP: z.array(z.number()).optional(),
      maxTokens: z.number().optional(),
    }),
    samplesPerCondition: z.number().min(1).max(1000),
    promptPoolId: z.string().optional(),
    requestsPerMinute: z.number().optional(),
    delayBetweenRequests: z.number().optional(),
  }),
});

// GET /api/v1/research - List all research experiments
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // For now, research experiments are not org-scoped
    // They are global research tools
    const experiments = await db.query.researchExperiments.findMany({
      orderBy: (researchExperiments, { desc }) => [desc(researchExperiments.createdAt)],
    });

    const response = NextResponse.json({ experiments });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching research experiments:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/v1/research - Create a new research experiment
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const body = await request.json();
    const validated = createExperimentSchema.parse(body);

    const [experiment] = await db
      .insert(researchExperiments)
      .values({
        name: validated.name,
        description: validated.description,
        status: 'draft',
        config: validated.config,
      })
      .returning();

    const response = NextResponse.json({ experiment }, { status: 201 });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation error', details: error.issues }, { status: 400 });
    }
    console.error('Error creating research experiment:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
