import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { organizations, apiKeys, monitors, sessions } from '@/db/schema';
import { eq, and, isNull, sql } from 'drizzle-orm';

export type OnboardingStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';

export interface OnboardingState {
  status: OnboardingStatus;
  currentStep: 1 | 2 | 3;
  completedSteps: number[];
  startedAt?: string;
  completedAt?: string;
  apiKeyId?: string;
  monitorId?: string;
  firstRequestAt?: string;
}

export interface OnboardingStatusResponse {
  status: OnboardingStatus;
  currentStep: 1 | 2 | 3;
  completedSteps: number[];
  apiKey?: {
    id: string;
    name: string;
    prefix: string;
  };
  monitor?: {
    id: string;
    name: string;
    providerType: string;
  };
  hasFirstRequest: boolean;
  firstRequestAt?: string;
  // For users with existing resources
  hasExistingApiKeys: boolean;
  hasExistingMonitors: boolean;
}

export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Get org with settings
    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
      columns: { settings: true },
    });

    const onboarding = org?.settings?.onboarding;

    // Check for existing resources (for users who may have skipped onboarding previously)
    const [existingApiKeysCount, existingMonitorsCount] = await Promise.all([
      db.select({ count: sql<number>`count(*)` })
        .from(apiKeys)
        .where(and(eq(apiKeys.orgId, orgId), isNull(apiKeys.revokedAt)))
        .then(rows => Number(rows[0].count)),
      db.select({ count: sql<number>`count(*)` })
        .from(monitors)
        .where(eq(monitors.orgId, orgId))
        .then(rows => Number(rows[0].count)),
    ]);

    // If onboarding is not set but user has resources, consider them completed
    if (!onboarding && (existingApiKeysCount > 0 || existingMonitorsCount > 0)) {
      // Check if they have any requests
      const hasRequests = await db.select({ count: sql<number>`count(*)` })
        .from(sessions)
        .innerJoin(monitors, eq(sessions.monitorId, monitors.id))
        .where(eq(monitors.orgId, orgId))
        .then(rows => Number(rows[0].count) > 0);

      if (hasRequests) {
        const response = NextResponse.json({
          status: 'completed',
          currentStep: 3,
          completedSteps: [1, 2, 3],
          hasFirstRequest: true,
          hasExistingApiKeys: existingApiKeysCount > 0,
          hasExistingMonitors: existingMonitorsCount > 0,
        } as OnboardingStatusResponse);
        return addRateLimitHeadersToResponse(response, orgId, plan);
      }
    }

    // Default state for new users
    if (!onboarding) {
      const response = NextResponse.json({
        status: 'not_started',
        currentStep: 1,
        completedSteps: [],
        hasFirstRequest: false,
        hasExistingApiKeys: existingApiKeysCount > 0,
        hasExistingMonitors: existingMonitorsCount > 0,
      } as OnboardingStatusResponse);
      return addRateLimitHeadersToResponse(response, orgId, plan);
    }

    // Fetch related resources if they exist in onboarding state
    let apiKeyData;
    let monitorData;

    if (onboarding.apiKeyId) {
      apiKeyData = await db.query.apiKeys.findFirst({
        where: and(
          eq(apiKeys.id, onboarding.apiKeyId),
          isNull(apiKeys.revokedAt)
        ),
        columns: { id: true, name: true, keyPrefix: true },
      });
    }

    if (onboarding.monitorId) {
      monitorData = await db.query.monitors.findFirst({
        where: eq(monitors.id, onboarding.monitorId),
        columns: { id: true, name: true, providerType: true },
      });
    }

    const response = NextResponse.json({
      status: onboarding.status,
      currentStep: onboarding.currentStep,
      completedSteps: onboarding.completedSteps,
      apiKey: apiKeyData ? {
        id: apiKeyData.id,
        name: apiKeyData.name,
        prefix: apiKeyData.keyPrefix,
      } : undefined,
      monitor: monitorData ? {
        id: monitorData.id,
        name: monitorData.name,
        providerType: monitorData.providerType,
      } : undefined,
      hasFirstRequest: !!onboarding.firstRequestAt,
      firstRequestAt: onboarding.firstRequestAt,
      hasExistingApiKeys: existingApiKeysCount > 0,
      hasExistingMonitors: existingMonitorsCount > 0,
    } as OnboardingStatusResponse);

    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('[Onboarding] Error fetching status:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
