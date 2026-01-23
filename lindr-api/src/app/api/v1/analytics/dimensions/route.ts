/**
 * Dimension trends API for analytics dashboard.
 *
 * GET /api/v1/analytics/dimensions?personaId=xxx&days=30
 * Returns dimension trends over time for a specific persona.
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { personas } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { getDimensionTrends, getDimensionComparison } from '@/lib/analytics/queries';

export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const personaId = searchParams.get('personaId');
    const daysParam = searchParams.get('days');
    const days = daysParam ? parseInt(daysParam, 10) : 30;

    // Validate days
    if (isNaN(days) || days < 1 || days > 365) {
      return NextResponse.json(
        { error: 'Invalid days. Must be between 1 and 365' },
        { status: 400 }
      );
    }

    // If personaId is provided, verify it belongs to the org
    if (personaId) {
      const persona = await db.query.personas.findFirst({
        where: and(
          eq(personas.id, personaId),
          eq(personas.orgId, orgId)
        ),
      });

      if (!persona) {
        return NextResponse.json(
          { error: 'Persona not found' },
          { status: 404 }
        );
      }

      // Get detailed dimension trends for this persona
      const trends = await getDimensionTrends(personaId, days);

      // Group trends by dimension for easier consumption
      const trendsByDimension = groupTrendsByDimension(trends);

      // Also get comparison data
      const comparison = await getDimensionComparison(orgId, personaId, days);

      const response = NextResponse.json({
        personaId,
        personaName: persona.name,
        days,
        trends: trendsByDimension,
        comparison,
      });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    // No personaId - return comparison for org's default/first persona
    const comparison = await getDimensionComparison(orgId, null, days);

    const response = NextResponse.json({
      days,
      comparison,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching dimension trends:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Group dimension trends by dimension for chart consumption.
 */
function groupTrendsByDimension(
  trends: Array<{
    date: string;
    dimension: string;
    target: number;
    actual: number;
    drift: number;
  }>
): Record<
  string,
  Array<{ date: string; target: number; actual: number; drift: number }>
> {
  const grouped: Record<
    string,
    Array<{ date: string; target: number; actual: number; drift: number }>
  > = {};

  for (const trend of trends) {
    if (!grouped[trend.dimension]) {
      grouped[trend.dimension] = [];
    }

    grouped[trend.dimension].push({
      date: trend.date,
      target: Math.round(trend.target),
      actual: Math.round(trend.actual),
      drift: Math.round(trend.drift),
    });
  }

  return grouped;
}
