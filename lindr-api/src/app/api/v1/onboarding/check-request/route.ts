import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { organizations, sessions } from '@/db/schema';
import { eq, asc } from 'drizzle-orm';

export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Get org with onboarding state
    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
      columns: { settings: true },
    });

    const onboarding = org?.settings?.onboarding;

    // If no onboarding state or no monitor, can't check for requests
    if (!onboarding?.monitorId) {
      const response = NextResponse.json({
        hasRequest: false,
        error: 'No monitor configured in onboarding',
      });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    // Check for any session from the onboarding monitor
    const session = await db.query.sessions.findFirst({
      where: eq(sessions.monitorId, onboarding.monitorId),
      orderBy: [asc(sessions.createdAt)],
    });

    if (session) {
      // Update onboarding state to completed
      const updatedOnboarding = {
        ...onboarding,
        status: 'completed' as const,
        completedSteps: [1, 2, 3],
        firstRequestAt: session.createdAt.toISOString(),
        completedAt: new Date().toISOString(),
      };

      await db
        .update(organizations)
        .set({
          settings: { ...org?.settings, onboarding: updatedOnboarding },
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, orgId));

      const response = NextResponse.json({
        hasRequest: true,
        requestDetails: {
          id: session.id,
          createdAt: session.createdAt,
          model: session.requestPayload?.model,
          latencyMs: session.latencyMs,
        },
      });
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    const response = NextResponse.json({ hasRequest: false });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('[Onboarding] Error checking for request:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
