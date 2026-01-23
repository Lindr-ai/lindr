import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { monitors, personas } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';

const updateMonitorSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  providerType: z.enum(['openai', 'anthropic', 'google', 'azure', 'meta', 'mistral', 'cohere', 'huggingface', 'self-hosted']).optional(),
  personaId: z.string().uuid().nullable().optional(),
  apiKeyEncrypted: z.string().nullable().optional(),
  endpointUrl: z.string().url().nullable().optional(),
  model: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  samplingRate: z.number().min(0).max(1).optional(),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/v1/monitors/[id] - Get a single monitor
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    const monitor = await db.query.monitors.findFirst({
      where: and(eq(monitors.id, id), eq(monitors.orgId, orgId)),
    });

    if (!monitor) {
      return NextResponse.json(
        { error: 'Monitor not found' },
        { status: 404 }
      );
    }

    // Get associated persona
    let persona = null;
    if (monitor.personaId) {
      persona = await db.query.personas.findFirst({
        where: eq(personas.id, monitor.personaId),
      });
    }

    const { apiKeyEncrypted, ...sanitizedMonitor } = monitor;
    const response = NextResponse.json({ monitor: { ...sanitizedMonitor, persona } });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching monitor:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PATCH /api/v1/monitors/[id] - Update a monitor
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    // Verify monitor exists and belongs to org
    const existingMonitor = await db.query.monitors.findFirst({
      where: and(eq(monitors.id, id), eq(monitors.orgId, orgId)),
    });

    if (!existingMonitor) {
      return NextResponse.json(
        { error: 'Monitor not found' },
        { status: 404 }
      );
    }

    const body = await request.json();
    const validated = updateMonitorSchema.parse(body);

    // Verify persona exists if provided
    if (validated.personaId) {
      const persona = await db.query.personas.findFirst({
        where: eq(personas.id, validated.personaId),
      });
      if (!persona || persona.orgId !== orgId) {
        return NextResponse.json(
          { error: 'Persona not found' },
          { status: 404 }
        );
      }
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (validated.name !== undefined) updateData.name = validated.name;
    if (validated.providerType !== undefined) updateData.providerType = validated.providerType;
    if (validated.personaId !== undefined) updateData.personaId = validated.personaId;
    if (validated.apiKeyEncrypted !== undefined) updateData.apiKeyEncrypted = validated.apiKeyEncrypted;
    if (validated.endpointUrl !== undefined) updateData.endpointUrl = validated.endpointUrl;
    if (validated.model !== undefined) updateData.model = validated.model;
    if (validated.isActive !== undefined) updateData.isActive = validated.isActive;
    if (validated.samplingRate !== undefined) updateData.samplingRate = validated.samplingRate;

    const [updatedMonitor] = await db
      .update(monitors)
      .set(updateData)
      .where(and(eq(monitors.id, id), eq(monitors.orgId, orgId)))
      .returning();

    const { apiKeyEncrypted, ...sanitizedMonitor } = updatedMonitor;
    const response = NextResponse.json({ monitor: sanitizedMonitor });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error updating monitor:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/v1/monitors/[id] - Delete a monitor
export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    // Verify monitor exists and belongs to org
    const existingMonitor = await db.query.monitors.findFirst({
      where: and(eq(monitors.id, id), eq(monitors.orgId, orgId)),
    });

    if (!existingMonitor) {
      return NextResponse.json(
        { error: 'Monitor not found' },
        { status: 404 }
      );
    }

    await db
      .delete(monitors)
      .where(and(eq(monitors.id, id), eq(monitors.orgId, orgId)));

    const response = NextResponse.json({ success: true });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error deleting monitor:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
