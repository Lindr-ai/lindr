import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { enqueueAnalyzeBatch } from '@/lib/queue/bullmq-queue';
import { getRedis } from '@/lib/redis';

/**
 * Request schema for batch text analysis
 */
const BatchAnalyzeRequestSchema = z.object({
  /** Array of texts to analyze (max 100) */
  texts: z.array(
    z.object({
      id: z.string(),
      content: z.string().min(1).max(50000),
    })
  ).min(1).max(100),
  /** Optional: include detailed signal breakdown */
  includeDetails: z.boolean().optional().default(false),
});

/**
 * POST /api/v1/analyze/batch
 *
 * Queue multiple texts for analysis in a single request.
 * Returns immediately with a batchId - poll GET /api/v1/analyze/batch/{id} for results.
 *
 * @example
 * ```typescript
 * // Submit batch analysis
 * const submitResponse = await fetch('/api/v1/analyze/batch', {
 *   method: 'POST',
 *   headers: {
 *     'Authorization': 'Bearer lindr_prod_...',
 *     'Content-Type': 'application/json',
 *   },
 *   body: JSON.stringify({
 *     texts: [
 *       { id: "1", content: "First text to analyze" },
 *       { id: "2", content: "Second text to analyze" },
 *     ],
 *     includeDetails: false,
 *   }),
 * });
 * const { batchId } = await submitResponse.json();
 * // { "batchId": "uuid", "status": "queued", "count": 2 }
 *
 * // Poll for results
 * const resultResponse = await fetch(`/api/v1/analyze/batch/${batchId}`, {
 *   headers: { 'Authorization': 'Bearer lindr_prod_...' },
 * });
 * const result = await resultResponse.json();
 * // { "status": "completed", "results": [...], "summary": {...} }
 * ```
 */
export async function POST(request: NextRequest) {
  try {
    // Verify auth and apply rate limiting
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    // Parse and validate request body
    const body = await request.json();
    const parseResult = BatchAnalyzeRequestSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Validation error',
          details: parseResult.error.flatten().fieldErrors
        },
        { status: 400 }
      );
    }

    const { texts, includeDetails } = parseResult.data;
    const batchId = crypto.randomUUID();
    const redis = getRedis();

    // Store initial queued state in Redis (1 hour TTL)
    await redis.setex(`analyze-batch:${batchId}`, 3600, JSON.stringify({
      status: 'queued',
      count: texts.length,
      createdAt: new Date().toISOString(),
    }));

    // Enqueue job for worker to process
    await enqueueAnalyzeBatch({ batchId, orgId, texts, includeDetails });

    const response = NextResponse.json(
      { batchId, status: 'queued', count: texts.length },
      { status: 202 }
    );
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('[Analyze Batch] Error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
