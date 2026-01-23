import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { alerts } from '@/db/schema';
import { and, eq } from 'drizzle-orm';

// POST /api/v1/alerts/acknowledge-all - Acknowledge all alerts for org
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan, session } = authResult;
    const { userId } = session;

    const acknowledgedAt = new Date();

    const updated = await db
      .update(alerts)
      .set({
        acknowledged: true,
        acknowledgedAt,
        acknowledgedBy: userId || null,
      })
      .where(and(eq(alerts.orgId, orgId), eq(alerts.acknowledged, false)))
      .returning({ id: alerts.id });

    const response = NextResponse.json({
      acknowledged: updated.length,
      acknowledgedAt: acknowledgedAt.toISOString(),
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error acknowledging alerts:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
