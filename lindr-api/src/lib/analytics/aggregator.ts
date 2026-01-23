/**
 * Daily analytics aggregation for persona drift tracking.
 * Aggregates session data into persona_analytics table.
 */

import { db } from '@/db';
import {
  sessions,
  personaAnalytics,
  monitors,
  alerts,
  organizations,
} from '@/db/schema';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import type { PersonalityScores } from '@/lib/persona/analyzer';

/**
 * Aggregate daily analytics for a specific organization and date.
 * Groups sessions by persona and monitor, calculates aggregates,
 * and upserts into persona_analytics table.
 */
export async function aggregateDailyAnalytics(
  orgId: string,
  date: Date
): Promise<AggregationResult> {
  const startOfDay = new Date(date);
  startOfDay.setUTCHours(0, 0, 0, 0);

  const endOfDay = new Date(date);
  endOfDay.setUTCHours(23, 59, 59, 999);

  const dateString = startOfDay.toISOString().split('T')[0];

  // Get all monitors for this org
  const orgMonitors = await db.query.monitors.findMany({
    where: eq(monitors.orgId, orgId),
  });

  if (orgMonitors.length === 0) {
    return {
      orgId,
      date: dateString,
      aggregated: 0,
      errors: [],
    };
  }

  const monitorIds = orgMonitors.map((m) => m.id);
  const results: AggregatedEntry[] = [];
  const errors: string[] = [];

  // Group sessions by (personaId, monitorId)
  // First, get all sessions for this org's monitors on this date
  const daySessions = await db.query.sessions.findMany({
    where: and(
      sql`${sessions.monitorId} = ANY(${monitorIds})`,
      gte(sessions.createdAt, startOfDay),
      lt(sessions.createdAt, endOfDay)
    ),
  });

  // Group sessions by personaId + monitorId
  const groupedSessions = new Map<string, typeof daySessions>();

  for (const session of daySessions) {
    const key = `${session.personaId ?? 'null'}_${session.monitorId}`;
    const existing = groupedSessions.get(key) ?? [];
    existing.push(session);
    groupedSessions.set(key, existing);
  }

  // Process each group
  for (const [key, groupSessions] of groupedSessions) {
    const [personaIdStr, monitorId] = key.split('_');
    const personaId = personaIdStr === 'null' ? null : personaIdStr;

    // Skip sessions without persona - can't calculate meaningful drift
    if (!personaId) {
      continue;
    }

    try {
      const aggregated = await aggregateGroup(
        orgId,
        personaId,
        monitorId,
        groupSessions,
        startOfDay,
        endOfDay,
        dateString
      );

      if (aggregated) {
        results.push(aggregated);
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`Failed to aggregate persona=${personaId} monitor=${monitorId}: ${errMsg}`);
    }
  }

  return {
    orgId,
    date: dateString,
    aggregated: results.length,
    entries: results,
    errors: errors.length > 0 ? errors : undefined,
  };
}

/**
 * Aggregate a specific group of sessions (same persona + monitor + date)
 */
async function aggregateGroup(
  orgId: string,
  personaId: string,
  monitorId: string,
  groupSessions: Array<typeof sessions.$inferSelect>,
  startOfDay: Date,
  endOfDay: Date,
  dateString: string
): Promise<AggregatedEntry | null> {
  if (groupSessions.length === 0) {
    return null;
  }

  // Calculate request count
  const requestCount = groupSessions.length;

  // Calculate drift score aggregates
  const driftScores = groupSessions
    .map((s) => s.driftScore)
    .filter((d): d is number => d !== null);

  const avgDriftScore = driftScores.length > 0
    ? driftScores.reduce((a, b) => a + b, 0) / driftScores.length
    : null;

  const maxDriftScore = driftScores.length > 0
    ? Math.max(...driftScores)
    : null;

  // Calculate dimension averages
  const dimensionAverages = calculateDimensionAverages(groupSessions);

  // Count alerts for this persona/monitor on this date
  const alertCount = await countAlerts(monitorId, personaId, startOfDay, endOfDay);

  // Upsert into persona_analytics
  const existing = await db.query.personaAnalytics.findFirst({
    where: and(
      eq(personaAnalytics.orgId, orgId),
      eq(personaAnalytics.personaId, personaId),
      eq(personaAnalytics.monitorId, monitorId),
      eq(personaAnalytics.date, dateString)
    ),
  });

  const analyticsData = {
    orgId,
    personaId,
    monitorId,
    date: dateString,
    requestCount,
    avgDriftScore,
    maxDriftScore,
    dimensionAverages,
    alertCount,
  };

  if (existing) {
    await db
      .update(personaAnalytics)
      .set(analyticsData)
      .where(eq(personaAnalytics.id, existing.id));
  } else {
    await db.insert(personaAnalytics).values(analyticsData);
  }

  return {
    personaId,
    monitorId,
    requestCount,
    avgDriftScore,
    maxDriftScore,
    alertCount,
  };
}

/**
 * Calculate average personality scores across sessions
 */
function calculateDimensionAverages(
  groupSessions: Array<typeof sessions.$inferSelect>
): PersonalityScores | null {
  const sessionsWithScores = groupSessions.filter(
    (s) => s.personalityScores !== null
  );

  if (sessionsWithScores.length === 0) {
    return null;
  }

  const dimensions: (keyof PersonalityScores)[] = [
    'openness',
    'conscientiousness',
    'extraversion',
    'agreeableness',
    'neuroticism',
    'assertiveness',
    'ambition',
    'resilience',
    'integrity',
    'curiosity',
  ];

  const averages: Partial<PersonalityScores> = {};

  for (const dim of dimensions) {
    const values = sessionsWithScores
      .map((s) => (s.personalityScores as PersonalityScores)?.[dim])
      .filter((v): v is number => typeof v === 'number');

    averages[dim] = values.length > 0
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 50;
  }

  return averages as PersonalityScores;
}

/**
 * Count alerts for a specific monitor/persona in a time range
 */
async function countAlerts(
  monitorId: string,
  personaId: string,
  startOfDay: Date,
  endOfDay: Date
): Promise<number> {
  const dayAlerts = await db.query.alerts.findMany({
    where: and(
      eq(alerts.monitorId, monitorId),
      eq(alerts.personaId, personaId),
      gte(alerts.createdAt, startOfDay),
      lt(alerts.createdAt, endOfDay)
    ),
    columns: { id: true },
  });

  return dayAlerts.length;
}

/**
 * Aggregate analytics for all organizations for a given date
 */
export async function aggregateAllOrgs(date: Date): Promise<AllOrgsResult> {
  const allOrgs = await db.query.organizations.findMany({
    columns: { id: true, name: true },
  });

  const results: AggregationResult[] = [];
  const errors: string[] = [];

  for (const org of allOrgs) {
    try {
      const result = await aggregateDailyAnalytics(org.id, date);
      results.push(result);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Unknown error';
      errors.push(`Org ${org.id}: ${errMsg}`);
    }
  }

  const totalAggregated = results.reduce((sum, r) => sum + r.aggregated, 0);

  return {
    date: date.toISOString().split('T')[0],
    orgsProcessed: allOrgs.length,
    totalAggregated,
    results,
    errors: errors.length > 0 ? errors : undefined,
  };
}

// Types

export interface AggregatedEntry {
  personaId: string;
  monitorId: string;
  requestCount: number;
  avgDriftScore: number | null;
  maxDriftScore: number | null;
  alertCount: number;
}

export interface AggregationResult {
  orgId: string;
  date: string;
  aggregated: number;
  entries?: AggregatedEntry[];
  errors?: string[];
}

export interface AllOrgsResult {
  date: string;
  orgsProcessed: number;
  totalAggregated: number;
  results: AggregationResult[];
  errors?: string[];
}
