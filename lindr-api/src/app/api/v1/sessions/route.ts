import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { monitors, personas, sessions } from '@/db/schema';
import { eq, inArray } from 'drizzle-orm';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

// GET /api/v1/sessions - List sessions for the organization
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const limitParam = searchParams.get('limit');
    const parsedLimit = limitParam ? parseInt(limitParam, 10) : DEFAULT_LIMIT;
    const safeLimit = Number.isFinite(parsedLimit) ? parsedLimit : DEFAULT_LIMIT;
    const limit = Math.min(Math.max(safeLimit, 1), MAX_LIMIT);

    const orgMonitors = await db.query.monitors.findMany({
      where: eq(monitors.orgId, orgId),
      columns: { id: true, name: true },
    });

    if (orgMonitors.length === 0) {
      const response = NextResponse.json({ sessions: [] });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    const monitorIds = orgMonitors.map((monitor) => monitor.id);
    const monitorMap = new Map(orgMonitors.map((monitor) => [monitor.id, monitor]));

    const sessionList = await db.query.sessions.findMany({
      where: inArray(sessions.monitorId, monitorIds),
      orderBy: (sessionTable, { desc }) => [desc(sessionTable.createdAt)],
      limit,
    });

    const personaIds = Array.from(
      new Set(sessionList.map((session) => session.personaId).filter(Boolean))
    ) as string[];

    const personaList = personaIds.length > 0
      ? await db.query.personas.findMany({
          where: inArray(personas.id, personaIds),
          columns: { id: true, name: true },
        })
      : [];

    const personaMap = new Map(personaList.map((persona) => [persona.id, persona]));

    const sessionsWithContext = sessionList.map((session) => {
      const monitor = monitorMap.get(session.monitorId);
      const persona = session.personaId ? personaMap.get(session.personaId) ?? null : null;

      return {
        id: session.id,
        monitorName: monitor?.name || 'Unknown Monitor',
        personaName: persona?.name ?? null,
        driftScore: session.driftScore ?? null,
        flagged: session.flagged ?? false,
        tokenCount: session.tokenCount ?? 0,
        latencyMs: session.latencyMs ?? 0,
        createdAt: session.createdAt,
        requestPreview: extractRequestPreview(session.requestPayload),
        responsePreview: extractResponsePreview(session.responsePayload),
      };
    });

    const response = NextResponse.json({ sessions: sessionsWithContext });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching sessions:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

function extractRequestPreview(
  payload: {
    messages?: Array<{ role: string; content: string }>;
    prompt?: string;
  } | null
): string {
  if (!payload) return '';

  if (Array.isArray(payload.messages) && payload.messages.length > 0) {
    const userMessage = payload.messages.find((msg) => msg.role === 'user');
    const message = userMessage || payload.messages[0];
    if (message?.content) {
      return truncateText(message.content, 160);
    }
  }

  if (payload.prompt) {
    return truncateText(payload.prompt, 160);
  }

  return '';
}

function extractResponsePreview(
  payload: {
    content?: string;
  } | null
): string {
  if (!payload?.content) return '';
  return truncateText(payload.content, 160);
}

function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const sliceLength = Math.max(0, maxLength - 3);
  return `${text.slice(0, sliceLength)}...`;
}
