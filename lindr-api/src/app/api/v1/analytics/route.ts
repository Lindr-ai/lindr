/**
 * Public analytics API for dashboard.
 *
 * GET /api/v1/analytics?range=7d&groupBy=day
 * Returns aggregated analytics for the organization.
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { eq } from 'drizzle-orm';
import {
  getAnalyticsByDateRange,
  getOverviewStats,
  getMonitorComparison,
  getDimensionComparison,
  getChartData,
} from '@/lib/analytics/queries';

type TimeRange = '7d' | '30d' | '90d';
type GroupBy = 'day' | 'week' | 'month';

/**
 * Parse time range string to start and end dates.
 */
function parseTimeRange(range: TimeRange): { startDate: Date; endDate: Date; days: number } {
  const endDate = new Date();
  const startDate = new Date();

  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  startDate.setDate(startDate.getDate() - days);

  return { startDate, endDate, days };
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const range = (searchParams.get('range') as TimeRange) || '7d';
    const groupBy = (searchParams.get('groupBy') as GroupBy) || 'day';
    const personaId = searchParams.get('personaId') || null;

    // Validate range
    if (!['7d', '30d', '90d'].includes(range)) {
      return NextResponse.json(
        { error: 'Invalid range. Must be 7d, 30d, or 90d' },
        { status: 400 }
      );
    }

    // Validate groupBy
    if (!['day', 'week', 'month'].includes(groupBy)) {
      return NextResponse.json(
        { error: 'Invalid groupBy. Must be day, week, or month' },
        { status: 400 }
      );
    }

    const { startDate, endDate, days } = parseTimeRange(range);

    // Fetch all analytics data in parallel
    const [stats, analytics, monitors, dimensions, chartData] = await Promise.all([
      getOverviewStats(orgId, days),
      getAnalyticsByDateRange(orgId, startDate, endDate, groupBy),
      getMonitorComparison(orgId, days),
      getDimensionComparison(orgId, personaId, days),
      getChartData(orgId, days),
    ]);

    const response = NextResponse.json({
      stats,
      analytics,
      monitors,
      dimensions,
      chartData,
      meta: {
        range,
        groupBy,
        startDate: startDate.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0],
      },
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching analytics:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
