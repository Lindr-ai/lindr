import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { monitors, personas, projects } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';

const createMonitorSchema = z.object({
  name: z.string().min(1).max(100),
  providerType: z.enum(['openai', 'anthropic', 'google', 'azure', 'meta', 'mistral', 'cohere', 'huggingface', 'self-hosted']),
  personaId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  apiKeyEncrypted: z.string().min(1).optional(),
  endpointUrl: z.string().url().optional(),
  model: z.string().max(200).optional(), // Increased for HuggingFace model IDs
  isActive: z.boolean().optional(),
  samplingRate: z.number().min(0).max(1).optional(),
});

// GET /api/v1/monitors - List all monitors for the organization
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');

    const filters = [eq(monitors.orgId, orgId)];
    if (projectId) {
      filters.push(eq(monitors.projectId, projectId));
    }

    const monitorList = await db.query.monitors.findMany({
      where: and(...filters),
      orderBy: (monitors, { desc }) => [desc(monitors.createdAt)],
    });
    const sanitizedMonitors = monitorList.map(({ apiKeyEncrypted, ...monitor }) => monitor);

    // Get personas for each monitor
    const personaIds = sanitizedMonitors
      .map((m) => m.personaId)
      .filter((id): id is string => id !== null);

    const personaMap = new Map();
    if (personaIds.length > 0) {
      const personaList = await db.query.personas.findMany({
        where: eq(personas.orgId, orgId),
      });
      personaList.forEach((p) => personaMap.set(p.id, p));
    }

    const monitorsWithPersonas = sanitizedMonitors.map((monitor) => ({
      ...monitor,
      persona: monitor.personaId ? personaMap.get(monitor.personaId) : null,
    }));

    const response = NextResponse.json({ monitors: monitorsWithPersonas });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching monitors:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/v1/monitors - Create a new monitor
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const body = await request.json();
    const validated = createMonitorSchema.parse(body);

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

    const [newMonitor] = await db
      .insert(monitors)
      .values({
        orgId: orgId,
        projectId: validated.projectId,
        name: validated.name,
        providerType: validated.providerType,
        personaId: validated.personaId,
        apiKeyEncrypted: validated.apiKeyEncrypted,
        endpointUrl: validated.endpointUrl,
        model: validated.model,
        isActive: validated.isActive ?? true,
        samplingRate: validated.samplingRate ?? 1.0,
      })
      .returning();

    const { apiKeyEncrypted, ...sanitizedMonitor } = newMonitor;
    const response = NextResponse.json({ monitor: sanitizedMonitor }, { status: 201 });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error creating monitor:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
