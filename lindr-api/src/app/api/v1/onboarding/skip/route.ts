import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { organizations } from '@/db/schema';
import { eq } from 'drizzle-orm';

export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Get current org
    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
    });

    if (!org) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }

    const currentOnboarding = org.settings?.onboarding || {
      status: 'not_started' as const,
      currentStep: 1 as const,
      completedSteps: [],
    };

    // Update to skipped status
    const updatedOnboarding = {
      ...currentOnboarding,
      status: 'skipped' as const,
      completedAt: new Date().toISOString(),
    };

    await db
      .update(organizations)
      .set({
        settings: { ...org.settings, onboarding: updatedOnboarding },
        updatedAt: new Date(),
      })
      .where(eq(organizations.id, orgId));

    const response = NextResponse.json({
      success: true,
      status: 'skipped',
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('[Onboarding] Error skipping onboarding:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
