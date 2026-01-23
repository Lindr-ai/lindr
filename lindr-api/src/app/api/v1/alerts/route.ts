import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { alerts, monitors, personas } from '@/db/schema';
import { and, eq, inArray } from 'drizzle-orm';

// GET /api/v1/alerts - List alerts for the organization
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    const conditions = [eq(alerts.orgId, orgId)];
    if (status === 'unacknowledged') {
      conditions.push(eq(alerts.acknowledged, false));
    }

    const alertList = await db.query.alerts.findMany({
      where: and(...conditions),
      orderBy: (alertTable, { desc }) => [desc(alertTable.createdAt)],
    });

    const monitorIds = Array.from(
      new Set(alertList.map((alert) => alert.monitorId).filter(Boolean))
    ) as string[];
    const personaIds = Array.from(
      new Set(alertList.map((alert) => alert.personaId).filter(Boolean))
    ) as string[];

    const [monitorList, personaList] = await Promise.all([
      monitorIds.length > 0
        ? db.query.monitors.findMany({
            where: inArray(monitors.id, monitorIds),
            columns: { id: true, name: true },
          })
        : Promise.resolve([]),
      personaIds.length > 0
        ? db.query.personas.findMany({
            where: inArray(personas.id, personaIds),
            columns: { id: true, name: true },
          })
        : Promise.resolve([]),
    ]);

    const monitorMap = new Map(monitorList.map((monitor) => [monitor.id, monitor]));
    const personaMap = new Map(personaList.map((persona) => [persona.id, persona]));

    const alertsWithContext = alertList.map((alert) => ({
      ...alert,
      monitor: alert.monitorId ? monitorMap.get(alert.monitorId) ?? null : null,
      persona: alert.personaId ? personaMap.get(alert.personaId) ?? null : null,
    }));

    const response = NextResponse.json({ alerts: alertsWithContext });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching alerts:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
