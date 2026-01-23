import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { sessions, monitors, personas, alerts, evalRuns } from '@/db/schema';
import { eq, and, gte, sql, isNull } from 'drizzle-orm';

export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Run queries in parallel for efficiency
    const [
      personasCount,
      monitorsCount,
      requestsToday,
      openAlerts,
      totalEvals,
      recentAlertsList,
      personaHealthList
    ] = await Promise.all([
      // 1. Active Personas
      db.select({ count: sql<number>`count(*)` })
        .from(personas)
        .where(eq(personas.orgId, orgId))
        .then(rows => Number(rows[0].count)),

      // 2. Monitors
      db.select({ count: sql<number>`count(*)` })
        .from(monitors)
        .where(eq(monitors.orgId, orgId))
        .then(rows => Number(rows[0].count)),

      // 3. Requests Today
      db.select({ count: sql<number>`count(*)` })
        .from(sessions)
        .innerJoin(monitors, eq(sessions.monitorId, monitors.id))
        .where(
          and(
            eq(monitors.orgId, orgId),
            gte(sessions.createdAt, today)
          )
        )
        .then(rows => Number(rows[0].count)),

      // 4. Open Alerts
      db.select({ count: sql<number>`count(*)` })
        .from(alerts)
        .where(
          and(
            eq(alerts.orgId, orgId),
            isNull(alerts.resolvedAt)
          )
        )
        .then(rows => Number(rows[0].count)),

      // 5. Total Completed Eval Runs
      db.select({ count: sql<number>`count(*)` })
        .from(evalRuns)
        .where(and(eq(evalRuns.orgId, orgId), eq(evalRuns.status, 'completed')))
        .then(rows => Number(rows[0].count)),

      // 6. Recent Alerts (for the list)
      db.select({
        id: alerts.id,
        title: alerts.title,
        severity: alerts.severity,
        createdAt: alerts.createdAt,
        monitorName: monitors.name,
        personaName: personas.name,
      })
      .from(alerts)
      .leftJoin(monitors, eq(alerts.monitorId, monitors.id))
      .leftJoin(personas, eq(alerts.personaId, personas.id))
      .where(eq(alerts.orgId, orgId))
      .orderBy(sql`${alerts.createdAt} DESC`)
      .limit(5),

      // 7. Persona Health (avg drift)
      db.select({
        name: personas.name,
        avgDrift: sql<number>`avg(${sessions.driftScore})`,
      })
      .from(personas)
      .leftJoin(sessions, eq(personas.id, sessions.personaId))
      .where(eq(personas.orgId, orgId))
      .groupBy(personas.id, personas.name)
      .limit(5)
    ]);

    const response = NextResponse.json({
      stats: {
        activePersonas: personasCount,
        monitors: monitorsCount,
        requestsToday,
        openAlerts,
        totalEvals,
      },
      recentAlerts: recentAlertsList,
      personaHealth: personaHealthList.map(p => ({
        name: p.name,
        health: p.avgDrift !== null ? Math.max(0, Math.round(100 - p.avgDrift)) : 100,
        status: (p.avgDrift || 0) > 30 ? 'critical' : (p.avgDrift || 0) > 15 ? 'warning' : 'healthy'
      }))
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
