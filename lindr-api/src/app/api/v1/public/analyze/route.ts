import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getRedis } from '@/lib/redis';
import { EnsemblePersonalityAnalyzer } from '@/lib/analysis/ensemble-analyzer';
import type { EnsembleAnalysisResult } from '@/lib/analysis/ensemble-analyzer';

/**
 * Request schema for public demo text analysis
 */
const PublicAnalyzeRequestSchema = z.object({
  /** Text content to analyze (min 100 chars, max 10K chars) */
  text: z.string().min(100, 'Text must be at least 100 characters').max(10000, 'Text must be under 10,000 characters'),
});

/**
 * IP-based rate limiting configuration for public demo
 */
const DEMO_RATE_LIMIT = {
  maxRequests: 5,
  windowSeconds: 60,
};

/**
 * Extract client IP from request headers.
 */
function getClientIP(request: NextRequest): string {
  // Check common proxy headers
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    // Take the first IP in the chain (original client)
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

  // Fallback to a placeholder if no IP found
  return 'unknown';
}

/**
 * Check IP-based rate limit for demo endpoint.
 * Returns { allowed, remaining, resetAt } or null if Redis unavailable.
 */
async function checkDemoRateLimit(ip: string): Promise<{
  allowed: boolean;
  remaining: number;
  resetAt: Date;
} | null> {
  try {
    const redis = getRedis();
    const key = `ratelimit:demo:${ip}`;
    const now = Date.now();
    const windowMs = DEMO_RATE_LIMIT.windowSeconds * 1000;
    const windowStart = now - windowMs;

    // Pipeline for atomic operations
    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(key, 0, windowStart);
    const requestId = `${now}-${Math.random().toString(36).substring(7)}`;
    pipeline.zadd(key, now, requestId);
    pipeline.zcard(key);
    pipeline.pexpire(key, windowMs);

    const results = await pipeline.exec();
    const count = (results?.[2]?.[1] as number) || 0;

    const remaining = Math.max(0, DEMO_RATE_LIMIT.maxRequests - count);
    const resetAt = new Date(now + windowMs);

    return {
      allowed: count <= DEMO_RATE_LIMIT.maxRequests,
      remaining,
      resetAt,
    };
  } catch (error) {
    console.error('[Public Analyze] Rate limit check failed:', error);
    // Allow request if Redis unavailable (fail open for demo)
    return null;
  }
}

/**
 * Generate a human-readable summary of the personality analysis.
 */
function generateSummary(result: EnsembleAnalysisResult): string {
  const { scores } = result;

  // Find top 3 strongest traits (highest deviation from 0.5 on 0-1 scale)
  const traits = Object.entries(scores)
    .map(([name, value]) => ({
      name,
      value,
      strength: Math.abs(value - 0.5),
    }))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 3);

  const traitDescriptions: Record<string, { high: string; low: string }> = {
    openness: { high: 'creative and curious', low: 'practical and conventional' },
    conscientiousness: { high: 'organized and reliable', low: 'flexible and spontaneous' },
    extraversion: { high: 'outgoing and energetic', low: 'reserved and thoughtful' },
    agreeableness: { high: 'warm and cooperative', low: 'direct and challenging' },
    neuroticism: { high: 'emotionally expressive', low: 'calm and stable' },
    assertiveness: { high: 'confident and decisive', low: 'accommodating and gentle' },
    ambition: { high: 'driven and goal-oriented', low: 'relaxed and content' },
    resilience: { high: 'adaptable and persistent', low: 'sensitive and cautious' },
    integrity: { high: 'principled and honest', low: 'pragmatic and flexible' },
    curiosity: { high: 'inquisitive and exploratory', low: 'focused and specialized' },
  };

  const descriptions = traits.map((trait) => {
    const desc = traitDescriptions[trait.name];
    if (!desc) return null;
    return trait.value > 0.5 ? desc.high : desc.low;
  }).filter(Boolean);

  if (descriptions.length === 0) {
    return 'A balanced personality profile with moderate expression across all dimensions.';
  }

  // Capitalize first word
  const first = descriptions[0]!;
  const capitalized = first.charAt(0).toUpperCase() + first.slice(1);
  const rest = descriptions.slice(1);

  if (rest.length === 0) {
    return `${capitalized}.`;
  }

  if (rest.length === 1) {
    return `${capitalized} and ${rest[0]}.`;
  }

  return `${capitalized}, ${rest.slice(0, -1).join(', ')}, and ${rest[rest.length - 1]}.`;
}

// Singleton analyzer instance
let analyzer: EnsemblePersonalityAnalyzer | null = null;

function getAnalyzer(): EnsemblePersonalityAnalyzer {
  if (!analyzer) {
    analyzer = new EnsemblePersonalityAnalyzer();
  }
  return analyzer;
}

/**
 * POST /api/v1/public/analyze
 *
 * Public endpoint for demo personality analysis.
 * No authentication required. IP-based rate limiting (5 req/min).
 *
 * @example
 * ```typescript
 * const response = await fetch('https://api.lindr.io/api/v1/public/analyze', {
 *   method: 'POST',
 *   headers: { 'Content-Type': 'application/json' },
 *   body: JSON.stringify({
 *     text: "I'd love to help you with that! Let me think of the best approach...",
 *   }),
 * });
 *
 * const result = await response.json();
 * // {
 * //   scores: { openness: 72, conscientiousness: 85, ... },
 * //   confidence: { openness: { level: 'high', ... }, ... },
 * //   summary: "Warm and cooperative, organized and reliable, and inquisitive."
 * // }
 * ```
 */
export async function POST(request: NextRequest) {
  const startTime = Date.now();

  try {
    // Get client IP for rate limiting
    const clientIP = getClientIP(request);

    // Check rate limit
    const rateLimitResult = await checkDemoRateLimit(clientIP);

    if (rateLimitResult && !rateLimitResult.allowed) {
      const retryAfter = Math.ceil((rateLimitResult.resetAt.getTime() - Date.now()) / 1000);
      return NextResponse.json(
        {
          error: 'Rate limit exceeded',
          message: 'Too many requests. Please try again later.',
          retryAfter,
        },
        {
          status: 429,
          headers: {
            'Retry-After': retryAfter.toString(),
            'X-RateLimit-Limit': DEMO_RATE_LIMIT.maxRequests.toString(),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': rateLimitResult.resetAt.toISOString(),
          },
        }
      );
    }

    // Parse and validate request body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: 'Invalid JSON body' },
        { status: 400 }
      );
    }

    const parseResult = PublicAnalyzeRequestSchema.safeParse(body);

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: 'Validation error',
          details: parseResult.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { text } = parseResult.data;

    // Run analysis synchronously
    const ensembleAnalyzer = getAnalyzer();
    const result = await ensembleAnalyzer.analyze(text);

    // Generate summary
    const summary = generateSummary(result);

    // Convert scores from 0-1 scale to 0-100 for frontend display
    const scoresAs100 = Object.fromEntries(
      Object.entries(result.scores).map(([key, value]) => [key, Math.round(value * 100)])
    );

    // Prepare response
    const response = {
      scores: scoresAs100,
      confidence: Object.fromEntries(
        Object.entries(result.confidence).map(([key, value]) => [
          key,
          value.level,
        ])
      ),
      overallConfidence: result.overallConfidence,
      summary,
      analyzedAt: result.analyzedAt.toISOString(),
      processingTimeMs: Date.now() - startTime,
    };

    // Add rate limit headers if available
    const headers: Record<string, string> = {
      'Cache-Control': 'no-store',
    };

    if (rateLimitResult) {
      headers['X-RateLimit-Limit'] = DEMO_RATE_LIMIT.maxRequests.toString();
      headers['X-RateLimit-Remaining'] = rateLimitResult.remaining.toString();
      headers['X-RateLimit-Reset'] = rateLimitResult.resetAt.toISOString();
    }

    return NextResponse.json(response, { headers });
  } catch (error) {
    console.error('[Public Analyze] Error:', error);
    return NextResponse.json(
      { error: 'Analysis failed. Please try again.' },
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
