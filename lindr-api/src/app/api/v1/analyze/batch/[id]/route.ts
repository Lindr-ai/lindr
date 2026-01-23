import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { getRedis } from '@/lib/redis';

/**
 * GET /api/v1/analyze/batch/{id}
 *
 * Retrieve the results of a batch text analysis job.
 * Poll this endpoint after submitting a POST /api/v1/analyze/batch request.
 *
 * @example
 * ```typescript
 * const response = await fetch('/api/v1/analyze/batch/abc123-uuid', {
 *   headers: { 'Authorization': 'Bearer lindr_prod_...' },
 * });
 *
 * const result = await response.json();
 * // If still processing:
 * // { "status": "queued", "count": 50, "createdAt": "2024-..." }
 *
 * // If completed:
 * // { "status": "completed", "results": [...], "summary": { "total": 50, "success": 48, "errors": 2 } }
 *
 * // If failed:
 * // { "status": "failed", "error": "..." }
 * ```
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Verify auth and apply rate limiting
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { id: batchId } = await params;
    const redis = getRedis();

    // Fetch result from Redis
    const result = await redis.get(`analyze-batch:${batchId}`);

    if (!result) {
      return NextResponse.json(
        { error: 'Batch analysis not found or expired' },
        { status: 404 }
      );
    }

    const response = NextResponse.json(JSON.parse(result));
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('[Analyze Batch] Error fetching result:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
