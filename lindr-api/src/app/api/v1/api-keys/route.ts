import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { apiKeys } from '@/db/schema';
import { eq, and, isNull, desc } from 'drizzle-orm';
import { z } from 'zod';
import {
  generateApiKey,
  DEFAULT_SCOPES,
  DEFAULT_EXPIRATION_MS,
  AVAILABLE_SCOPES,
  type Scope,
} from '@/lib/api-keys';
import { enforceOrgApiKeyLimit } from '@/lib/billing/enforce';
import { PlanLimitError } from '@/lib/errors';

const createApiKeySchema = z.object({
  name: z.string().min(1).max(100),
  scopes: z.array(z.enum(['gateway', 'read', 'write', 'admin'])).optional(),
  expiresInDays: z.number().min(1).max(365).optional(),
});

/**
 * GET /api/v1/api-keys - List all API keys for the organization
 *
 * Returns masked keys (prefix + last 4 chars only)
 */
export async function GET(request: NextRequest) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Get all non-revoked API keys
    const keys = await db.query.apiKeys.findMany({
      where: and(
        eq(apiKeys.orgId, orgId),
        isNull(apiKeys.revokedAt)
      ),
      orderBy: [desc(apiKeys.createdAt)],
    });

    // Return masked key information
    const maskedKeys = keys.map((key) => ({
      id: key.id,
      name: key.name,
      prefix: key.keyPrefix,
      lastFour: key.keyLastFour,
      scopes: key.scopes || [],
      lastUsedAt: key.lastUsedAt,
      expiresAt: key.expiresAt,
      createdAt: key.createdAt,
    }));

    const response = NextResponse.json({ apiKeys: maskedKeys });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching API keys:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/v1/api-keys - Create a new API key
 *
 * Returns the full key ONCE. It will never be shown again.
 */
export async function POST(request: NextRequest) {
  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Enforce plan-based API key limit
    await enforceOrgApiKeyLimit(orgId);

    const body = await request.json();
    const validated = createApiKeySchema.parse(body);

    // Determine environment based on org plan or setting
    // For now, default to 'prod'
    const env = 'prod' as const;

    // Generate the API key
    const { key, hash, prefix, lastFour } = await generateApiKey(env);

    // Calculate expiration
    const expiresAt = validated.expiresInDays
      ? new Date(Date.now() + validated.expiresInDays * 24 * 60 * 60 * 1000)
      : new Date(Date.now() + DEFAULT_EXPIRATION_MS);

    // Validate scopes
    const scopes: Scope[] = validated.scopes || [...DEFAULT_SCOPES];
    const validScopeIds = AVAILABLE_SCOPES.map(s => s.id);
    const invalidScopes = scopes.filter(s => !validScopeIds.includes(s));
    if (invalidScopes.length > 0) {
      return NextResponse.json(
        { error: `Invalid scopes: ${invalidScopes.join(', ')}` },
        { status: 400 }
      );
    }

    // Insert the key
    const [newKey] = await db
      .insert(apiKeys)
      .values({
        orgId,
        name: validated.name,
        keyHash: hash,
        keyPrefix: prefix,
        keyLastFour: lastFour,
        scopes: scopes,
        expiresAt,
      })
      .returning();

    // Return the full key ONCE
    const response = NextResponse.json(
      {
        apiKey: {
          id: newKey.id,
          name: newKey.name,
          key, // Full key - shown only once!
          prefix: newKey.keyPrefix,
          lastFour: newKey.keyLastFour,
          scopes: newKey.scopes,
          expiresAt: newKey.expiresAt,
          createdAt: newKey.createdAt,
        },
        warning: 'Store this key securely. It will not be shown again.',
      },
      { status: 201 }
    );
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(error.toJSON(), { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error creating API key:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
