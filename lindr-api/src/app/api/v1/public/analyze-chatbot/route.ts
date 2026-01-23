import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { chatbotAnalyses } from '@/db/schema';
import { getRedis } from '@/lib/redis';
import { enqueueChatbotAnalysis } from '@/lib/queue/chatbot-queue';

/**
 * Request schema for chatbot analysis
 */
const AnalyzeChatbotRequestSchema = z.object({
  /** Website URL to analyze */
  url: z.string().url('Please enter a valid URL'),
});

/**
 * IP-based rate limiting for chatbot analyzer (more restrictive)
 */
const CHATBOT_RATE_LIMIT = {
  maxRequests: 3,
  windowSeconds: 3600, // 1 hour
};

/**
 * Extract client IP from request headers
 */
function getClientIP(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }

  const realIP = request.headers.get('x-real-ip');
  if (realIP) {
    return realIP;
  }

  const cfIP = request.headers.get('cf-connecting-ip');
  if (cfIP) {
    return cfIP;
  }

  return 'unknown';
}

/**
 * Check IP-based rate limit for chatbot analyzer
 */
async function checkRateLimit(ip: string): Promise<{
  allowed: boolean;
  remaining: number;
  resetAt: Date;
} | null> {
  try {
    const redis = getRedis();
    const key = `ratelimit:chatbot:${ip}`;
    const now = Date.now();
    const windowMs = CHATBOT_RATE_LIMIT.windowSeconds * 1000;
    const windowStart = now - windowMs;

    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(key, 0, windowStart);
    const requestId = `${now}-${Math.random().toString(36).substring(7)}`;
    pipeline.zadd(key, now, requestId);
    pipeline.zcard(key);
    pipeline.pexpire(key, windowMs);

    const results = await pipeline.exec();
    const count = (results?.[2]?.[1] as number) || 0;

    const remaining = Math.max(0, CHATBOT_RATE_LIMIT.maxRequests - count);
    const resetAt = new Date(now + windowMs);

    return {
      allowed: count <= CHATBOT_RATE_LIMIT.maxRequests,
      remaining,
      resetAt,
    };
  } catch (error) {
    console.error('[Chatbot Analyzer] Rate limit check failed:', error);
    return null;
  }
}

/**
 * Normalize URL for consistency
 */
function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    // Ensure https
    if (parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
    // Remove trailing slash from path
    parsed.pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * POST /api/v1/public/analyze-chatbot
 *
 * Submit a website URL to analyze its chatbot personality.
 * Returns a slug for polling results.
 *
 * Rate limit: 3 requests per hour per IP
 */
export async function POST(request: NextRequest) {
  try {
    const clientIP = getClientIP(request);

    // Check rate limit
    const rateLimitResult = await checkRateLimit(clientIP);

    if (rateLimitResult && !rateLimitResult.allowed) {
      const retryAfter = Math.ceil((rateLimitResult.resetAt.getTime() - Date.now()) / 1000);
      return NextResponse.json(
        {
          error: 'Rate limit exceeded',
          message: 'You can analyze up to 3 chatbots per hour. Please try again later.',
          retryAfter,
        },
        {
          status: 429,
          headers: {
            'Retry-After': retryAfter.toString(),
            'X-RateLimit-Limit': CHATBOT_RATE_LIMIT.maxRequests.toString(),
            'X-RateLimit-Remaining': '0',
          },
        }
      );
    }

    // Parse request body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON body' },
        { status: 400 }
      );
    }

    const parseResult = AnalyzeChatbotRequestSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Validation error',
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const normalizedUrl = normalizeUrl(parseResult.data.url);

    // Generate a unique share slug
    const shareSlug = nanoid(10);

    // Create database record
    const [analysis] = await db
      .insert(chatbotAnalyses)
      .values({
        shareSlug,
        url: normalizedUrl,
        status: 'pending',
        ipAddress: clientIP,
      })
      .returning({ id: chatbotAnalyses.id, shareSlug: chatbotAnalyses.shareSlug });

    // Enqueue the analysis job
    try {
      await enqueueChatbotAnalysis({
        analysisId: analysis.id,
        url: normalizedUrl,
        ipAddress: clientIP,
      });
    } catch (queueError) {
      console.error('[Chatbot Analyzer] Failed to enqueue job:', queueError);
      // Update status to failed if queue fails
      await db
        .update(chatbotAnalyses)
        .set({
          status: 'failed',
          errorMessage: 'Failed to start analysis. Please try again.',
        })
        .where(eq(chatbotAnalyses.id, analysis.id));

      return NextResponse.json(
        { error: 'Failed to start analysis. Please try again.' },
        { status: 500 }
      );
    }

    // Return the slug for polling
    const response = {
      slug: analysis.shareSlug,
      status: 'pending',
      pollUrl: `/api/v1/public/analyze-chatbot/${analysis.shareSlug}`,
      message: 'Analysis started. Poll the pollUrl for results.',
    };

    const headers: Record<string, string> = {
      'Cache-Control': 'no-store',
    };

    if (rateLimitResult) {
      headers['X-RateLimit-Limit'] = CHATBOT_RATE_LIMIT.maxRequests.toString();
      headers['X-RateLimit-Remaining'] = rateLimitResult.remaining.toString();
    }

    return NextResponse.json(response, { status: 202, headers });
  } catch (error) {
    console.error('[Chatbot Analyzer] Error:', error);
    return NextResponse.json(
      { error: 'Failed to submit analysis. Please try again.' },
      { status: 500 }
    );
  }
}

/**
 * OPTIONS handler for CORS preflight
 */
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  });
}
