import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { apiKeys } from '@/db/schema';
import { eq, and, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AVAILABLE_SCOPES, type Scope } from '@/lib/api-keys';

const updateApiKeySchema = z.object({
  name: z.string().min(1).max(100).optional(),
  scopes: z.array(z.enum(['gateway', 'read', 'write', 'admin'])).optional(),
});

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * GET /api/v1/api-keys/[id] - Get a single API key (masked)
 */
export async function GET(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    const apiKey = await db.query.apiKeys.findFirst({
      where: and(
        eq(apiKeys.id, id),
        eq(apiKeys.orgId, orgId),
        isNull(apiKeys.revokedAt)
      ),
    });

    if (!apiKey) {
      return NextResponse.json(
        { error: 'API key not found' },
        { status: 404 }
      );
    }

    const response = NextResponse.json({
      apiKey: {
        id: apiKey.id,
        name: apiKey.name,
        prefix: apiKey.keyPrefix,
        lastFour: apiKey.keyLastFour,
        scopes: apiKey.scopes || [],
        lastUsedAt: apiKey.lastUsedAt,
        expiresAt: apiKey.expiresAt,
        createdAt: apiKey.createdAt,
      },
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching API key:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/v1/api-keys/[id] - Update name or scopes
 */
export async function PATCH(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    // Verify key exists and belongs to org
    const existingKey = await db.query.apiKeys.findFirst({
      where: and(
        eq(apiKeys.id, id),
        eq(apiKeys.orgId, orgId),
        isNull(apiKeys.revokedAt)
      ),
    });

    if (!existingKey) {
      return NextResponse.json(
        { error: 'API key not found' },
        { status: 404 }
      );
    }

    const body = await request.json();
    const validated = updateApiKeySchema.parse(body);

    // Validate scopes if provided
    if (validated.scopes) {
      const validScopeIds = AVAILABLE_SCOPES.map(s => s.id);
      const invalidScopes = validated.scopes.filter(s => !validScopeIds.includes(s));
      if (invalidScopes.length > 0) {
        return NextResponse.json(
          { error: `Invalid scopes: ${invalidScopes.join(', ')}` },
          { status: 400 }
        );
      }
    }

    const updateData: Record<string, unknown> = {};
    if (validated.name !== undefined) updateData.name = validated.name;
    if (validated.scopes !== undefined) updateData.scopes = validated.scopes;

    const [updatedKey] = await db
      .update(apiKeys)
      .set(updateData)
      .where(and(eq(apiKeys.id, id), eq(apiKeys.orgId, orgId)))
      .returning();

    const response = NextResponse.json({
      apiKey: {
        id: updatedKey.id,
        name: updatedKey.name,
        prefix: updatedKey.keyPrefix,
        lastFour: updatedKey.keyLastFour,
        scopes: updatedKey.scopes || [],
        lastUsedAt: updatedKey.lastUsedAt,
        expiresAt: updatedKey.expiresAt,
        createdAt: updatedKey.createdAt,
      },
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error updating API key:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/v1/api-keys/[id] - Revoke an API key (soft delete)
 */
export async function DELETE(
  request: NextRequest,
  context: RouteContext
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;
    const { id } = await context.params;

    // Verify key exists and belongs to org
    const existingKey = await db.query.apiKeys.findFirst({
      where: and(
        eq(apiKeys.id, id),
        eq(apiKeys.orgId, orgId),
        isNull(apiKeys.revokedAt)
      ),
    });

    if (!existingKey) {
      return NextResponse.json(
        { error: 'API key not found' },
        { status: 404 }
      );
    }

    // Soft delete by setting revokedAt
    await db
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(and(eq(apiKeys.id, id), eq(apiKeys.orgId, orgId)));

    const response = NextResponse.json({ success: true });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error revoking API key:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
