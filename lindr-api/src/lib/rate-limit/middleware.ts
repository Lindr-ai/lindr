/**
 * Rate limiting middleware helper for API routes.
 *
 * Since Next.js middleware runs on Edge runtime which doesn't support
 * all Node.js features, this helper should be called from individual
 * API routes after authentication.
 *
 * In open-source mode, rate limiting is disabled by default.
 */

import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit, getRateLimitStatus, addRateLimitHeaders, RateLimitResult } from './index';
import { RateLimitError as RateLimitErrorType } from '../errors';
import { recordRateLimitCheck } from '../metrics';
import { isOpenSourceMode } from '../auth/open';

// Rate limiting can be explicitly disabled via environment variable
const DISABLE_RATE_LIMIT = process.env.DISABLE_RATE_LIMIT === 'true';

export interface RateLimitContext {
  orgId: string;
  plan: string;
}

/**
 * Apply rate limiting to a request.
 *
 * Call this at the start of API route handlers after authentication.
 *
 * @example
 * ```typescript
 * export async function GET(request: NextRequest) {
 *   const auth = await verifyAuth(request);
 *   const rateLimit = await applyRateLimit(auth.orgId, auth.plan);
 *   if (rateLimit) return rateLimit; // Rate limit exceeded
 *
 *   // Continue with request handling...
 * }
 * ```
 */
export async function applyRateLimit(
  orgId: string,
  plan: string
): Promise<NextResponse | null> {
  // Bypass rate limiting in open-source mode or when explicitly disabled
  if (isOpenSourceMode() || DISABLE_RATE_LIMIT) {
    return null;
  }

  try {
    const result = await checkRateLimit(orgId, plan, 'minute');

    if (!result.allowed) {
      // Record rate limit exceeded metric
      recordRateLimitCheck('exceeded', plan);

      const retryAfter = Math.ceil((result.resetAt.getTime() - Date.now()) / 1000);
      const response = NextResponse.json(
        {
          error: 'Rate limit exceeded',
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfter,
        },
        { status: 429 }
      );

      addRateLimitHeaders(response.headers, result);
      response.headers.set('Retry-After', retryAfter.toString());

      return response;
    }

    // Record allowed request
    recordRateLimitCheck('allowed');

    return null; // Rate limit not exceeded
  } catch (error) {
    // If rate limiting fails (e.g., Redis down), log and continue
    console.error('[RateLimit] Error checking rate limit:', error);
    return null;
  }
}

/**
 * Create rate limit headers from a successful rate limit check.
 *
 * Call this to add rate limit headers to successful responses.
 * Uses getRateLimitStatus which does NOT increment the counter
 * (checkRateLimit was previously used here, causing double-counting).
 */
export async function getRateLimitHeaders(
  orgId: string,
  plan: string
): Promise<Record<string, string>> {
  try {
    // Use getRateLimitStatus to avoid double-counting
    // (checkRateLimit increments the counter, getRateLimitStatus does not)
    const result = await getRateLimitStatus(orgId, plan, 'minute');

    if (result.limit === -1) {
      return {}; // Unlimited, no headers needed
    }

    return {
      'X-RateLimit-Limit': result.limit.toString(),
      'X-RateLimit-Remaining': result.remaining.toString(),
      'X-RateLimit-Reset': result.resetAt.toISOString(),
    };
  } catch (error) {
    console.error('[RateLimit] Error getting rate limit headers:', error);
    return {};
  }
}

/**
 * Higher-order function to wrap API handlers with rate limiting.
 *
 * @example
 * ```typescript
 * export const GET = withRateLimit(async (request, context) => {
 *   // Your handler logic here
 *   return NextResponse.json({ data: 'success' });
 * });
 * ```
 */
export function withRateLimit<T>(
  handler: (
    request: NextRequest,
    context: RateLimitContext
  ) => Promise<NextResponse>
) {
  return async (
    request: NextRequest,
    context: RateLimitContext
  ): Promise<NextResponse> => {
    const rateLimitResponse = await applyRateLimit(context.orgId, context.plan);
    if (rateLimitResponse) {
      return rateLimitResponse;
    }

    const response = await handler(request, context);

    // Add rate limit headers to successful responses
    try {
      const headers = await getRateLimitHeaders(context.orgId, context.plan);
      Object.entries(headers).forEach(([key, value]) => {
        response.headers.set(key, value);
      });
    } catch (error) {
      // Ignore header errors
    }

    return response;
  };
}
