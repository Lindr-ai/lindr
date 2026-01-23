/**
 * Open-source authentication module.
 *
 * Provides authentication bypass for self-hosted deployments.
 * Returns a static default organization context for all requests.
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { organizations } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { validateApiKey } from '../api-keys/validate';

// Default organization for open-source mode
export const DEFAULT_ORG_ID = '00000000-0000-0000-0000-000000000000';
export const DEFAULT_CLERK_ORG_ID = 'org_default';

export interface OpenAuthContext {
  session: {
    userId: string;
    orgId: string;
    orgRole: string;
  };
  orgId: string;
  clerkOrgId: string;
  plan: string;
}

/**
 * Check if open-source mode is enabled.
 * Auto-enables when CLERK_SECRET_KEY is not configured.
 */
export function isOpenSourceMode(): boolean {
  return process.env.OPEN_SOURCE_MODE === 'true' || !process.env.CLERK_SECRET_KEY;
}

/**
 * Ensure the default organization exists in the database.
 * Creates it if it doesn't exist.
 */
export async function ensureDefaultOrg(): Promise<void> {
  const existing = await db.query.organizations.findFirst({
    where: eq(organizations.id, DEFAULT_ORG_ID),
  });

  if (!existing) {
    console.log('[OpenAuth] Creating default organization for open-source mode');
    await db
      .insert(organizations)
      .values({
        id: DEFAULT_ORG_ID,
        name: 'Default Organization',
        slug: 'default',
        clerkOrgId: DEFAULT_CLERK_ORG_ID,
        plan: 'enterprise',
      })
      .onConflictDoNothing();
  }
}

/**
 * Open-source authentication - always allows access with default org.
 * Optionally validates API keys if provided (for SDK usage).
 *
 * @param request - The incoming request
 * @returns Auth context with default organization
 */
export async function verifyAuthOpen(
  request: NextRequest
): Promise<OpenAuthContext | NextResponse> {
  // Check for API key (optional - for SDK/programmatic access)
  const authHeader = request.headers.get('Authorization');
  if (authHeader?.startsWith('Bearer lindr_')) {
    const token = authHeader.replace('Bearer ', '');
    const apiKeyValidation = await validateApiKey(token);
    if (apiKeyValidation) {
      return {
        session: {
          userId: `api-key:${apiKeyValidation.apiKeyId}`,
          orgId: DEFAULT_CLERK_ORG_ID,
          orgRole: 'admin',
        },
        orgId: apiKeyValidation.orgId,
        clerkOrgId: DEFAULT_CLERK_ORG_ID,
        plan: 'enterprise',
      };
    }
    // Invalid API key - but in open-source mode, we still allow access
    console.warn('[OpenAuth] Invalid API key provided, falling back to default org');
  }

  // Ensure default org exists
  await ensureDefaultOrg();

  return {
    session: {
      userId: 'open-source-user',
      orgId: DEFAULT_CLERK_ORG_ID,
      orgRole: 'admin',
    },
    orgId: DEFAULT_ORG_ID,
    clerkOrgId: DEFAULT_CLERK_ORG_ID,
    plan: 'enterprise',
  };
}
