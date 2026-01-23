/**
 * Internal endpoint for daily analytics aggregation.
 * Called by cron at midnight UTC, or manually with ?date=YYYY-MM-DD.
 * Uses distributed locking to prevent duplicate execution in multi-instance deployments.
 *
 * POST /api/v1/internal/aggregate
 * GET /api/v1/internal/aggregate - Check status
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { personaAnalytics, organizations } from '@/db/schema';
import { aggregateAllOrgs, aggregateDailyAnalytics } from '@/lib/analytics/aggregator';
import { and, eq, gte, lte } from 'drizzle-orm';
import { withLock } from '@/lib/resilience';

/**
 * Internal API key for cron/worker authentication.
 */
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;

/**
 * POST - Run aggregation for all orgs (or specific org/date).
 *
 * Body options:
 * - date: YYYY-MM-DD (default: yesterday UTC)
 * - orgId: specific org to aggregate (optional)
 */
export async function POST(request: NextRequest) {
  try {
    // Authenticate internal request
    const authHeader = request.headers.get('authorization');
    const providedKey = authHeader?.replace('Bearer ', '');

    if (!INTERNAL_API_KEY || providedKey !== INTERNAL_API_KEY) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Parse options from body or query params
    let dateStr: string | null = null;
    let orgId: string | null = null;

    // Check query params first
    const { searchParams } = new URL(request.url);
    dateStr = searchParams.get('date');
    orgId = searchParams.get('orgId');

    // Override with body if present
    try {
      const body = await request.json();
      if (body.date) dateStr = body.date;
      if (body.orgId) orgId = body.orgId;
    } catch {
      // No body or invalid JSON, use query params
    }

    // Default to yesterday UTC
    const date = dateStr ? new Date(dateStr) : getYesterdayUTC();

    // Validate date
    if (isNaN(date.getTime())) {
      return NextResponse.json(
        { error: 'Invalid date format. Use YYYY-MM-DD' },
        { status: 400 }
      );
    }

    // Prevent future dates
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (date >= today) {
      return NextResponse.json(
        { error: 'Cannot aggregate future or current day. Use yesterday or earlier.' },
        { status: 400 }
      );
    }

    const startTime = Date.now();
    const lockDateStr = date.toISOString().split('T')[0];

    if (orgId) {
      // Aggregate for specific org (no locking needed for single org)
      const org = await db.query.organizations.findFirst({
        where: eq(organizations.id, orgId),
      });

      if (!org) {
        return NextResponse.json(
          { error: 'Organization not found' },
          { status: 404 }
        );
      }

      const result = await aggregateDailyAnalytics(orgId, date);
      const duration = Date.now() - startTime;

      return NextResponse.json({
        message: `Aggregation complete for org ${org.name}`,
        duration: `${duration}ms`,
        result,
      });
    }

    // Use distributed lock for full aggregation to prevent duplicate execution
    const lockResult = await withLock(
      `cron:aggregate-all:${lockDateStr}`,
      async () => {
        const result = await aggregateAllOrgs(date);
        return result;
      },
      { ttlMs: 1800000 } // 30 minute lock TTL for potentially long aggregation
    );

    // Check if job was skipped due to lock
    if (lockResult.skipped) {
      return NextResponse.json({
        message: 'Aggregation already running on another instance',
        skipped: true,
      });
    }

    // Check for errors
    if (lockResult.error) {
      console.error('Error in aggregate job:', lockResult.error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }

    const duration = Date.now() - startTime;

    return NextResponse.json({
      message: 'Aggregation complete for all organizations',
      duration: `${duration}ms`,
      ...lockResult.result,
    });
  } catch (error) {
    console.error('Error in aggregate endpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * GET - Check aggregation status for a date range.
 */
export async function GET(request: NextRequest) {
  try {
    // Authenticate internal request
    const authHeader = request.headers.get('authorization');
    const providedKey = authHeader?.replace('Bearer ', '');

    if (!INTERNAL_API_KEY || providedKey !== INTERNAL_API_KEY) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const daysBack = parseInt(searchParams.get('days') || '7', 10);

    // Get aggregation stats for recent days
    const endDate = getYesterdayUTC();
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - daysBack + 1);

    const startStr = startDate.toISOString().split('T')[0];
    const endStr = endDate.toISOString().split('T')[0];

    // Count analytics entries by date
    const analytics = await db.query.personaAnalytics.findMany({
      where: and(
        gte(personaAnalytics.date, startStr),
        lte(personaAnalytics.date, endStr)
      ),
      columns: { date: true, requestCount: true },
    });

    // Group by date
    const byDate = new Map<string, { entries: number; requests: number }>();
    for (const a of analytics) {
      const existing = byDate.get(a.date) ?? { entries: 0, requests: 0 };
      existing.entries += 1;
      existing.requests += a.requestCount ?? 0;
      byDate.set(a.date, existing);
    }

    // Convert to array sorted by date
    const dateStats = Array.from(byDate.entries())
      .map(([date, stats]) => ({ date, ...stats }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Check for missing dates
    const missingDates: string[] = [];
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const dateStr = currentDate.toISOString().split('T')[0];
      if (!byDate.has(dateStr)) {
        missingDates.push(dateStr);
      }
      currentDate.setDate(currentDate.getDate() + 1);
    }

    // Count total orgs
    const allOrgs = await db.query.organizations.findMany({
      columns: { id: true },
    });

    return NextResponse.json({
      dateRange: { start: startStr, end: endStr },
      totalOrgs: allOrgs.length,
      dateStats,
      missingDates,
      healthy: missingDates.length === 0,
    });
  } catch (error) {
    console.error('Error checking aggregate status:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Get yesterday's date in UTC.
 */
function getYesterdayUTC(): Date {
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  today.setDate(today.getDate() - 1);
  return today;
}
