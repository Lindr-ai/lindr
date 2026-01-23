import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { organizations } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { applyRateLimit, getRateLimitHeaders } from '../rate-limit/middleware';
import { validateApiKey } from '../api-keys/validate';
import { verifyAuthOpen, isOpenSourceMode } from './open';

// Dynamic import for Clerk (only loaded when needed and available)
let verifyToken: ((token: string, options: { secretKey: string }) => Promise<{ sub: string; org_id?: string; org_role?: string }>) | null = null;
if (!isOpenSourceMode()) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const clerk = require('@clerk/backend');
    verifyToken = clerk.verifyToken;
  } catch {
    console.warn('[Auth] Clerk not available - running in open-source mode');
  }
}

// Self-hosted: default to enterprise plan (unlimited)
const DEFAULT_PLAN = process.env.DEFAULT_PLAN || 'enterprise';

export interface AuthSession {
  userId: string;
  orgId: string | null;
  orgRole: string | null;
}

export interface AuthContext {
  session: AuthSession;
  orgId: string;  // Internal org UUID
  clerkOrgId: string;  // Clerk org ID
  plan: string;
}

/**
 * Verify authentication from JWT token or API key in Authorization header.
 * Supports both Clerk JWT tokens and Lindr API keys (lindr_prod_*, lindr_test_*).
 */
export async function verifyAuth(request: NextRequest): Promise<AuthSession | null> {
  try {
    const authHeader = request.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return null;
    }

    const token = authHeader.replace('Bearer ', '');

    // Check if this is a Lindr API key
    if (token.startsWith('lindr_')) {
      const apiKeyValidation = await validateApiKey(token);
      if (!apiKeyValidation) {
        console.error('[Auth] Invalid API key');
        return null;
      }

      // Get the organization's Clerk org ID for compatibility
      const org = await db.query.organizations.findFirst({
        where: eq(organizations.id, apiKeyValidation.orgId),
        columns: { clerkOrgId: true },
      });

      return {
        userId: `api-key:${apiKeyValidation.apiKeyId}`,
        orgId: org?.clerkOrgId || null,
        orgRole: 'admin', // API keys have admin access by default
      };
    }

    // Otherwise, verify as Clerk JWT token
    if (!process.env.CLERK_SECRET_KEY || !verifyToken) {
      console.error('[Auth] CLERK_SECRET_KEY is not set or Clerk is not available');
      return null;
    }

    const payload = await verifyToken(token, {
      secretKey: process.env.CLERK_SECRET_KEY,
    });

    console.log('[Auth] Clerk token verified for user:', payload.sub, 'org:', payload.org_id);

    return {
      userId: payload.sub,
      orgId: payload.org_id || null,
      orgRole: payload.org_role || null,
    };
  } catch (error) {
    console.error('[Auth] Token verification failed:', error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Helper to require authentication and return 401 if not authenticated.
 */
export async function requireAuth(request: NextRequest): Promise<AuthSession> {
  const session = await verifyAuth(request);
  if (!session) {
    throw new AuthError('Unauthorized', 401);
  }
  return session;
}

/**
 * Helper to require organization membership.
 */
export async function requireOrg(request: NextRequest): Promise<AuthSession & { orgId: string }> {
  const session = await requireAuth(request);
  if (!session.orgId) {
    throw new AuthError('Organization required', 403);
  }
  return session as AuthSession & { orgId: string };
}

export class AuthError extends Error {
  constructor(
    message: string,
    public statusCode: number = 401
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

/**
 * Resolve Clerk org ID to internal org UUID.
 * Returns the organization record with internal ID.
 */
export async function resolveOrgId(clerkOrgId: string): Promise<{
  id: string;
  plan: string;
  stripeCustomerId: string | null;
  name: string;
} | null> {
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.clerkOrgId, clerkOrgId),
    columns: {
      id: true,
      plan: true,
      stripeCustomerId: true,
      name: true,
    },
  });
  if (!org) {
    return null;
  }

  const plan = org.plan ?? DEFAULT_PLAN;
  return { ...org, plan };
}

/**
 * Verify auth and resolve org ID for billing routes.
 * Returns both the session and the resolved internal org ID.
 * Auto-creates personal organization if needed.
 */
export async function verifyAuthWithOrg(request: NextRequest): Promise<{
  session: AuthSession;
  org: { id: string; plan: string; stripeCustomerId: string | null; name: string };
} | NextResponse> {
  const session = await verifyAuth(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Use Clerk org if available, otherwise use personal org based on userId
  const orgIdentifier = session.orgId || `personal_${session.userId}`;

  let org = await resolveOrgId(orgIdentifier);

  // Auto-create personal organization if it doesn't exist
  if (!org) {
    console.log('[Auth] Creating personal organization for user:', session.userId);
    const [newOrg] = await db
      .insert(organizations)
      .values({
        name: 'Personal',
        slug: `personal-${session.userId.replace(/[^a-z0-9]/gi, '').slice(0, 20)}-${Date.now()}`,
        clerkOrgId: orgIdentifier,
        plan: DEFAULT_PLAN,
      })
      .returning();
    org = { ...newOrg, plan: newOrg.plan || DEFAULT_PLAN };
  }

  return { session, org };
}

/**
 * Check if user has admin role in organization.
 */
export function isOrgAdmin(session: AuthSession): boolean {
  return session.orgRole === 'admin' || session.orgRole === 'org:admin';
}

/**
 * Combined auth + org lookup + rate limiting helper.
 *
 * Returns either an error response (rate limited or auth error) or
 * the full auth context with org ID and plan.
 *
 * @example
 * ```typescript
 * export async function GET(request: NextRequest) {
 *   const result = await verifyAuthWithRateLimit(request);
 *   if (result instanceof NextResponse) {
 *     return result; // Rate limit or auth error
 *   }
 *   const { orgId, plan, session } = result;
 *   // Continue with handler...
 * }
 * ```
 */
export async function verifyAuthWithRateLimit(
  request: NextRequest
): Promise<AuthContext | NextResponse> {
  // Open-source mode: bypass Clerk auth entirely
  if (isOpenSourceMode()) {
    return verifyAuthOpen(request);
  }

  // Verify auth
  const session = await verifyAuth(request);
  if (!session) {
    console.error('[Auth] verifyAuth returned null - token invalid or missing');
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  // Use Clerk org if available, otherwise use personal org based on userId
  const orgIdentifier = session.orgId || `personal_${session.userId}`;

  // Get or create organization
  let org = await db.query.organizations.findFirst({
    where: eq(organizations.clerkOrgId, orgIdentifier),
  });

  // Auto-create personal organization if it doesn't exist
  if (!org) {
    console.log('[Auth] Creating personal organization for user:', session.userId);
    const [newOrg] = await db
      .insert(organizations)
      .values({
        name: 'Personal',
        slug: `personal-${session.userId.replace(/[^a-z0-9]/gi, '').slice(0, 20)}-${Date.now()}`,
        clerkOrgId: orgIdentifier,
        plan: DEFAULT_PLAN,
      })
      .returning();
    org = newOrg;
  }

  // Get plan (default to enterprise for self-hosted)
  const plan = org.plan || DEFAULT_PLAN;

  // Apply rate limit
  const rateLimitResponse = await applyRateLimit(org.id, plan);
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  return {
    session,
    orgId: org.id,
    clerkOrgId: orgIdentifier,
    plan,
  };
}

/**
 * Add rate limit headers to a successful response.
 */
export async function addRateLimitHeadersToResponse(
  response: NextResponse,
  orgId: string,
  plan: string
): Promise<NextResponse> {
  const headers = await getRateLimitHeaders(orgId, plan);
  Object.entries(headers).forEach(([key, value]) => {
    response.headers.set(key, value);
  });
  return response;
}
