import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { alerts } from '@/db/schema';
import { and, eq } from 'drizzle-orm';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// PATCH /api/v1/alerts/[id] - Acknowledge an alert
export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan, session } = authResult;
    const { userId } = session;
    const { id } = await context.params;

    const existingAlert = await db.query.alerts.findFirst({
      where: and(eq(alerts.id, id), eq(alerts.orgId, orgId)),
    });

    if (!existingAlert) {
      return NextResponse.json(
        { error: 'Alert not found' },
        { status: 404 }
      );
    }

    if (existingAlert.acknowledged) {
      const response = NextResponse.json({ alert: existingAlert });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    const [updatedAlert] = await db
      .update(alerts)
      .set({
        acknowledged: true,
        acknowledgedAt: new Date(),
        acknowledgedBy: userId || null,
      })
      .where(eq(alerts.id, id))
      .returning();

    const response = NextResponse.json({ alert: updatedAlert });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error acknowledging alert:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
