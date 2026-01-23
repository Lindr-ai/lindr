import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { personas } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';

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

const updatePersonaSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  dimensions: dimensionsSchema.optional(),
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
  isDefault: z.boolean().optional(),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/v1/personas/[id] - Get a single persona
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    const persona = await db.query.personas.findFirst({
      where: and(eq(personas.id, id), eq(personas.orgId, orgId)),
    });

    if (!persona) {
      return NextResponse.json(
        { error: 'Persona not found' },
        { status: 404 }
      );
    }

    const response = NextResponse.json({ persona });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching persona:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PATCH /api/v1/personas/[id] - Update a persona
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    // Verify persona exists and belongs to org
    const existingPersona = await db.query.personas.findFirst({
      where: and(eq(personas.id, id), eq(personas.orgId, orgId)),
    });

    if (!existingPersona) {
      return NextResponse.json(
        { error: 'Persona not found' },
        { status: 404 }
      );
    }

    const body = await request.json();
    const validated = updatePersonaSchema.parse(body);

    // Build update object
    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (validated.name) updateData.name = validated.name;
    if (validated.description !== undefined) updateData.description = validated.description;

    if (validated.dimensions) {
      updateData.dimensions = validated.dimensions;
    }

    if (validated.tolerances) {
      updateData.tolerances = Object.fromEntries(
        Object.entries(validated.tolerances).map(([key, value]) => [
          key,
          typeof value === 'number' ? value : undefined,
        ])
      );
    }

    if (validated.isDefault !== undefined) {
      // If setting as default, unset other defaults first
      if (validated.isDefault) {
        await db
          .update(personas)
          .set({ isDefault: false })
          .where(eq(personas.orgId, orgId));
      }
      updateData.isDefault = validated.isDefault;
    }

    const [updatedPersona] = await db
      .update(personas)
      .set(updateData)
      .where(and(eq(personas.id, id), eq(personas.orgId, orgId)))
      .returning();

    const response = NextResponse.json({ persona: updatedPersona });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error updating persona:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/v1/personas/[id] - Delete a persona
export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    // Verify persona exists and belongs to org
    const existingPersona = await db.query.personas.findFirst({
      where: and(eq(personas.id, id), eq(personas.orgId, orgId)),
    });

    if (!existingPersona) {
      return NextResponse.json(
        { error: 'Persona not found' },
        { status: 404 }
      );
    }

    await db
      .delete(personas)
      .where(and(eq(personas.id, id), eq(personas.orgId, orgId)));

    const response = NextResponse.json({ success: true });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error deleting persona:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
