import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { sessions, monitors, personas } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/v1/sessions/[id] - Get details for a single session
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    // Get session with monitor and persona names
    const session = await db
      .select({
        session: sessions,
        monitorName: monitors.name,
        personaName: personas.name,
      })
      .from(sessions)
      .innerJoin(monitors, eq(sessions.monitorId, monitors.id))
      .leftJoin(personas, eq(sessions.personaId, personas.id))
      .where(
        and(
          eq(sessions.id, id),
          eq(monitors.orgId, orgId)
        )
      )
      .limit(1)
      .then(rows => rows[0]);

    if (!session) {
      return NextResponse.json(
        { error: 'Session not found' },
        { status: 404 }
      );
    }

    const response = NextResponse.json({
      ...session.session,
      monitorName: session.monitorName,
      personaName: session.personaName,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching session details:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
