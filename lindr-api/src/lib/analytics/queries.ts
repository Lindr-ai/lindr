/**
 * Reusable analytics query functions for dashboard and API.
 */

import { db } from '@/db';
import {
  personaAnalytics,
  personas,
  monitors,
  sessions,
  alerts,
} from '@/db/schema';
import { and, eq, gte, lte, sql, desc } from 'drizzle-orm';
import type { PersonalityScores } from '@/lib/persona/analyzer';

// Types

export interface AnalyticsRow {
  date: string;
  requestCount: number;
  avgDriftScore: number | null;
  maxDriftScore: number | null;
  alertCount: number;
  dimensionAverages: PersonalityScores | null;
}

export interface DimensionTrend {
  date: string;
  dimension: string;
  target: number;
  actual: number;
  drift: number;
}

export interface MonitorStats {
  monitorId: string;
  monitorName: string;
  providerType: string;
  requestCount: number;
  avgDriftScore: number | null;
  maxDriftScore: number | null;
  alertCount: number;
}

export interface OverviewStats {
  totalRequests: number;
  avgDriftScore: number | null;
  alertsTriggered: number;
  monitorsActive: number;
}

export interface DimensionComparison {
  dimension: string;
  label: string;
  target: number;
  actual: number;
  trend: 'up' | 'down' | 'stable';
  change: number;
}

// Query Functions

/**
 * Get aggregated analytics by date range with grouping.
 */
export async function getAnalyticsByDateRange(
  orgId: string,
  startDate: Date,
  endDate: Date,
  groupBy: 'day' | 'week' | 'month' = 'day'
): Promise<AnalyticsRow[]> {
  const startStr = startDate.toISOString().split('T')[0];
  const endStr = endDate.toISOString().split('T')[0];

  // Get all analytics in the date range
  const analytics = await db.query.personaAnalytics.findMany({
    where: and(
      eq(personaAnalytics.orgId, orgId),
      gte(personaAnalytics.date, startStr),
      lte(personaAnalytics.date, endStr)
    ),
    orderBy: (pa, { asc }) => [asc(pa.date)],
  });

  if (groupBy === 'day') {
    // Group by date, aggregating across personas/monitors
    return aggregateByDate(analytics);
  }

  if (groupBy === 'week') {
    return aggregateByPeriod(analytics, getWeekKey);
  }

  // month
  return aggregateByPeriod(analytics, getMonthKey);
}

/**
 * Get dimension trends for a specific persona over time.
 */
export async function getDimensionTrends(
  personaId: string,
  days: number = 30
): Promise<DimensionTrend[]> {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const startStr = startDate.toISOString().split('T')[0];
  const endStr = endDate.toISOString().split('T')[0];

  // Get the persona's target dimensions
  const persona = await db.query.personas.findFirst({
    where: eq(personas.id, personaId),
  });

  if (!persona || !persona.dimensions) {
    return [];
  }

  const targetDimensions = persona.dimensions as PersonalityScores;

  // Get analytics for this persona
  const analytics = await db.query.personaAnalytics.findMany({
    where: and(
      eq(personaAnalytics.personaId, personaId),
      gte(personaAnalytics.date, startStr),
      lte(personaAnalytics.date, endStr)
    ),
    orderBy: (pa, { asc }) => [asc(pa.date)],
  });

  // Build trends for each dimension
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

  const trends: DimensionTrend[] = [];

  for (const analytic of analytics) {
    if (!analytic.dimensionAverages) continue;

    const actualDimensions = analytic.dimensionAverages as PersonalityScores;

    for (const dim of dimensions) {
      trends.push({
        date: analytic.date,
        dimension: dim,
        target: targetDimensions[dim] ?? 50,
        actual: actualDimensions[dim] ?? 50,
        drift: Math.abs((actualDimensions[dim] ?? 50) - (targetDimensions[dim] ?? 50)),
      });
    }
  }

  return trends;
}

/**
 * Get monitor comparison stats for an organization.
 */
export async function getMonitorComparison(
  orgId: string,
  days: number = 30
): Promise<MonitorStats[]> {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const startStr = startDate.toISOString().split('T')[0];
  const endStr = endDate.toISOString().split('T')[0];

  // Get all monitors for this org
  const orgMonitors = await db.query.monitors.findMany({
    where: eq(monitors.orgId, orgId),
  });

  const stats: MonitorStats[] = [];

  for (const monitor of orgMonitors) {
    // Get analytics for this monitor
    const monitorAnalytics = await db.query.personaAnalytics.findMany({
      where: and(
        eq(personaAnalytics.monitorId, monitor.id),
        gte(personaAnalytics.date, startStr),
        lte(personaAnalytics.date, endStr)
      ),
    });

    const totalRequests = monitorAnalytics.reduce(
      (sum, a) => sum + (a.requestCount ?? 0),
      0
    );

    const driftScores = monitorAnalytics
      .map((a) => a.avgDriftScore)
      .filter((d): d is number => d !== null);

    const avgDriftScore = driftScores.length > 0
      ? driftScores.reduce((a, b) => a + b, 0) / driftScores.length
      : null;

    const maxScores = monitorAnalytics
      .map((a) => a.maxDriftScore)
      .filter((d): d is number => d !== null);

    const maxDriftScore = maxScores.length > 0
      ? Math.max(...maxScores)
      : null;

    const totalAlerts = monitorAnalytics.reduce(
      (sum, a) => sum + (a.alertCount ?? 0),
      0
    );

    stats.push({
      monitorId: monitor.id,
      monitorName: monitor.name,
      providerType: monitor.providerType,
      requestCount: totalRequests,
      avgDriftScore,
      maxDriftScore,
      alertCount: totalAlerts,
    });
  }

  // Sort by request count descending
  return stats.sort((a, b) => b.requestCount - a.requestCount);
}

/**
 * Get overview stats for the analytics dashboard.
 */
export async function getOverviewStats(
  orgId: string,
  days: number = 7
): Promise<OverviewStats> {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const startStr = startDate.toISOString().split('T')[0];
  const endStr = endDate.toISOString().split('T')[0];

  // Get aggregated analytics
  const analytics = await db.query.personaAnalytics.findMany({
    where: and(
      eq(personaAnalytics.orgId, orgId),
      gte(personaAnalytics.date, startStr),
      lte(personaAnalytics.date, endStr)
    ),
  });

  const totalRequests = analytics.reduce(
    (sum, a) => sum + (a.requestCount ?? 0),
    0
  );

  const driftScores = analytics
    .map((a) => a.avgDriftScore)
    .filter((d): d is number => d !== null);

  const avgDriftScore = driftScores.length > 0
    ? driftScores.reduce((a, b) => a + b, 0) / driftScores.length
    : null;

  const alertsTriggered = analytics.reduce(
    (sum, a) => sum + (a.alertCount ?? 0),
    0
  );

  // Count active monitors
  const activeMonitors = await db.query.monitors.findMany({
    where: and(
      eq(monitors.orgId, orgId),
      eq(monitors.isActive, true)
    ),
    columns: { id: true },
  });

  return {
    totalRequests,
    avgDriftScore,
    alertsTriggered,
    monitorsActive: activeMonitors.length,
  };
}

/**
 * Get dimension comparison for dashboard (target vs actual with trends).
 */
export async function getDimensionComparison(
  orgId: string,
  personaId: string | null,
  days: number = 7
): Promise<DimensionComparison[]> {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const startStr = startDate.toISOString().split('T')[0];
  const endStr = endDate.toISOString().split('T')[0];

  // Get persona target dimensions
  let targetDimensions: PersonalityScores | null = null;

  if (personaId) {
    const persona = await db.query.personas.findFirst({
      where: eq(personas.id, personaId),
    });
    targetDimensions = persona?.dimensions as PersonalityScores | null;
  } else {
    // Use default persona or first persona
    const defaultPersona = await db.query.personas.findFirst({
      where: and(eq(personas.orgId, orgId), eq(personas.isDefault, true)),
    });

    if (defaultPersona) {
      targetDimensions = defaultPersona.dimensions as PersonalityScores;
    } else {
      const firstPersona = await db.query.personas.findFirst({
        where: eq(personas.orgId, orgId),
      });
      targetDimensions = firstPersona?.dimensions as PersonalityScores | null;
    }
  }

  if (!targetDimensions) {
    return [];
  }

  // Get analytics for the period
  const whereCondition = personaId
    ? and(
        eq(personaAnalytics.personaId, personaId),
        gte(personaAnalytics.date, startStr),
        lte(personaAnalytics.date, endStr)
      )
    : and(
        eq(personaAnalytics.orgId, orgId),
        gte(personaAnalytics.date, startStr),
        lte(personaAnalytics.date, endStr)
      );

  const analytics = await db.query.personaAnalytics.findMany({
    where: whereCondition,
    orderBy: (pa, { asc }) => [asc(pa.date)],
  });

  // Calculate dimension averages across all analytics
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

  const dimensionLabels: Record<keyof PersonalityScores, string> = {
    openness: 'Openness',
    conscientiousness: 'Conscientiousness',
    extraversion: 'Extraversion',
    agreeableness: 'Agreeableness',
    neuroticism: 'Neuroticism',
    assertiveness: 'Assertiveness',
    ambition: 'Ambition',
    resilience: 'Resilience',
    integrity: 'Integrity',
    curiosity: 'Curiosity',
  };

  const comparisons: DimensionComparison[] = [];

  for (const dim of dimensions) {
    const target = targetDimensions[dim] ?? 50;

    // Get all actual values for this dimension
    const values = analytics
      .filter((a) => a.dimensionAverages)
      .map((a) => (a.dimensionAverages as PersonalityScores)[dim])
      .filter((v): v is number => typeof v === 'number');

    if (values.length === 0) {
      comparisons.push({
        dimension: dim,
        label: dimensionLabels[dim],
        target: Math.round(target),
        actual: Math.round(target),
        trend: 'stable',
        change: 0,
      });
      continue;
    }

    const actual = values.reduce((a, b) => a + b, 0) / values.length;

    // Calculate trend by comparing first half to second half
    const halfPoint = Math.floor(values.length / 2);
    const firstHalf = values.slice(0, halfPoint);
    const secondHalf = values.slice(halfPoint);

    let trend: 'up' | 'down' | 'stable' = 'stable';
    let change = 0;

    if (firstHalf.length > 0 && secondHalf.length > 0) {
      const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
      change = Math.abs(secondAvg - firstAvg);

      if (secondAvg > firstAvg + 2) {
        trend = 'up';
      } else if (secondAvg < firstAvg - 2) {
        trend = 'down';
      }
    }

    comparisons.push({
      dimension: dim,
      label: dimensionLabels[dim],
      target: Math.round(target),
      actual: Math.round(actual),
      trend,
      change: Math.round(change),
    });
  }

  return comparisons;
}

/**
 * Get chart data in Recharts-compatible format.
 */
export async function getChartData(
  orgId: string,
  days: number = 7
): Promise<ChartDataPoint[]> {
  const endDate = new Date();
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  const analytics = await getAnalyticsByDateRange(orgId, startDate, endDate, 'day');

  return analytics.map((a) => ({
    date: a.date,
    avgDrift: a.avgDriftScore !== null ? Math.round(a.avgDriftScore * 100) / 100 : 0,
    requests: a.requestCount,
    alerts: a.alertCount,
  }));
}

export interface ChartDataPoint {
  date: string;
  avgDrift: number;
  requests: number;
  alerts: number;
}

// Helper functions

function aggregateByDate(
  analytics: Array<typeof personaAnalytics.$inferSelect>
): AnalyticsRow[] {
  const byDate = new Map<string, typeof analytics>();

  for (const a of analytics) {
    const existing = byDate.get(a.date) ?? [];
    existing.push(a);
    byDate.set(a.date, existing);
  }

  const results: AnalyticsRow[] = [];

  for (const [date, entries] of byDate) {
    const requestCount = entries.reduce((sum, e) => sum + (e.requestCount ?? 0), 0);

    const driftScores = entries
      .map((e) => e.avgDriftScore)
      .filter((d): d is number => d !== null);

    const avgDriftScore = driftScores.length > 0
      ? driftScores.reduce((a, b) => a + b, 0) / driftScores.length
      : null;

    const maxScores = entries
      .map((e) => e.maxDriftScore)
      .filter((d): d is number => d !== null);

    const maxDriftScore = maxScores.length > 0 ? Math.max(...maxScores) : null;

    const alertCount = entries.reduce((sum, e) => sum + (e.alertCount ?? 0), 0);

    const dimensionAverages = averageDimensionAverages(entries);

    results.push({
      date,
      requestCount,
      avgDriftScore,
      maxDriftScore,
      alertCount,
      dimensionAverages,
    });
  }

  return results.sort((a, b) => a.date.localeCompare(b.date));
}

function aggregateByPeriod(
  analytics: Array<typeof personaAnalytics.$inferSelect>,
  getKey: (date: string) => string
): AnalyticsRow[] {
  const byPeriod = new Map<string, typeof analytics>();

  for (const a of analytics) {
    const key = getKey(a.date);
    const existing = byPeriod.get(key) ?? [];
    existing.push(a);
    byPeriod.set(key, existing);
  }

  const results: AnalyticsRow[] = [];

  for (const [period, entries] of byPeriod) {
    const requestCount = entries.reduce((sum, e) => sum + (e.requestCount ?? 0), 0);

    const driftScores = entries
      .map((e) => e.avgDriftScore)
      .filter((d): d is number => d !== null);

    const avgDriftScore = driftScores.length > 0
      ? driftScores.reduce((a, b) => a + b, 0) / driftScores.length
      : null;

    const maxScores = entries
      .map((e) => e.maxDriftScore)
      .filter((d): d is number => d !== null);

    const maxDriftScore = maxScores.length > 0 ? Math.max(...maxScores) : null;

    const alertCount = entries.reduce((sum, e) => sum + (e.alertCount ?? 0), 0);

    const dimensionAverages = averageDimensionAverages(entries);

    results.push({
      date: period,
      requestCount,
      avgDriftScore,
      maxDriftScore,
      alertCount,
      dimensionAverages,
    });
  }

  return results.sort((a, b) => a.date.localeCompare(b.date));
}

function getWeekKey(dateStr: string): string {
  const date = new Date(dateStr);
  const startOfWeek = new Date(date);
  startOfWeek.setDate(date.getDate() - date.getDay());
  return startOfWeek.toISOString().split('T')[0];
}

function getMonthKey(dateStr: string): string {
  return dateStr.substring(0, 7); // YYYY-MM
}

function averageDimensionAverages(
  entries: Array<typeof personaAnalytics.$inferSelect>
): PersonalityScores | null {
  const withDimensions = entries.filter((e) => e.dimensionAverages !== null);

  if (withDimensions.length === 0) {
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
    const values = withDimensions
      .map((e) => (e.dimensionAverages as PersonalityScores)?.[dim])
      .filter((v): v is number => typeof v === 'number');

    averages[dim] = values.length > 0
      ? values.reduce((a, b) => a + b, 0) / values.length
      : 50;
  }

  return averages as PersonalityScores;
}
