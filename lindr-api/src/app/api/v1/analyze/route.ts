import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { enqueueAnalyzeText } from '@/lib/queue/bullmq-queue';
import { getRedis } from '@/lib/redis';

/**
 * Request schema for text analysis
 */
const AnalyzeRequestSchema = z.object({
  /** Text content to analyze */
  text: z.string().min(1).max(50000),
  /** Optional: include detailed signal breakdown */
  includeDetails: z.boolean().optional().default(false),
});

/**
 * POST /api/v1/analyze
 *
 * Queue text for personality analysis across all 10 dimensions.
 * Returns immediately with an analysisId - poll GET /api/v1/analyze/{id} for results.
 *
 * @example
 * ```typescript
 * // Submit analysis
 * const submitResponse = await fetch('/api/v1/analyze', {
 *   method: 'POST',
 *   headers: {
 *     'Authorization': 'Bearer lindr_prod_...',
 *     'Content-Type': 'application/json',
 *   },
 *   body: JSON.stringify({
 *     text: "I'm excited to collaborate on this project!",
 *     includeDetails: true,
 *   }),
 * });
 * const { analysisId } = await submitResponse.json();
 * // { "analysisId": "uuid", "status": "queued" }
 *
 * // Poll for results
 * const resultResponse = await fetch(`/api/v1/analyze/${analysisId}`, {
 *   headers: { 'Authorization': 'Bearer lindr_prod_...' },
 * });
 * const result = await resultResponse.json();
 * // { "status": "completed", "scores": {...}, "confidence": {...} }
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
    const parseResult = AnalyzeRequestSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Validation error',
          details: parseResult.error.flatten().fieldErrors
        },
        { status: 400 }
      );
    }

    const { text, includeDetails } = parseResult.data;
    const analysisId = crypto.randomUUID();
    const redis = getRedis();

    // Store initial queued state in Redis (1 hour TTL)
    await redis.setex(`analysis:${analysisId}`, 3600, JSON.stringify({
      status: 'queued',
      createdAt: new Date().toISOString(),
    }));

    // Enqueue job for worker to process
    await enqueueAnalyzeText({ analysisId, orgId, text, includeDetails });

    const response = NextResponse.json(
      { analysisId, status: 'queued' },
      { status: 202 }
    );
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('[Analyze] Error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
