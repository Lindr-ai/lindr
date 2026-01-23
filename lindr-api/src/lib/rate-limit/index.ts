/**
 * Redis-backed sliding window rate limiter.
 */

import Redis from 'ioredis';
import { getPlanLimits, isUnlimited } from '../billing/plans';
import { RateLimitError } from '../errors';

// Redis client (initialized lazily)
let redis: Redis | null = null;

function getRedis(): Redis {
  if (!redis) {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      throw new Error('REDIS_URL environment variable is not set');
    }
    redis = new Redis(redisUrl);
  }
  return redis;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
  limit: number;
}

export type RateLimitWindow = 'minute' | 'day';

const WINDOW_MS: Record<RateLimitWindow, number> = {
  minute: 60 * 1000,
  day: 24 * 60 * 60 * 1000,
};

/**
 * Check if an organization is within their rate limit.
 *
 * Uses a sliding window algorithm with Redis sorted sets.
 */
export async function checkRateLimit(
  orgId: string,
  plan: string,
  window: RateLimitWindow = 'minute'
): Promise<RateLimitResult> {
  const limits = getPlanLimits(plan);
  // Daily limit derived from included messages (includedMessages / 30)
  const dailyLimit = limits.includedMessages === -1 ? -1 : Math.ceil(limits.includedMessages / 30);
  const limit = window === 'minute' ? limits.requestsPerMinute : dailyLimit;
  const windowMs = WINDOW_MS[window];

  // Unlimited plans always pass
  if (isUnlimited(limit)) {
    return {
      allowed: true,
      remaining: -1,
      resetAt: new Date(),
      limit: -1,
    };
  }

  const client = getRedis();
  const key = `ratelimit:${window}:${orgId}`;
  const now = Date.now();
  const windowStart = now - windowMs;

  // Use a pipeline for atomic operations
  const pipeline = client.pipeline();

  // Remove expired entries
  pipeline.zremrangebyscore(key, 0, windowStart);

  // Add current request
  const requestId = `${now}-${Math.random().toString(36).substring(7)}`;
  pipeline.zadd(key, now, requestId);

  // Count requests in window
  pipeline.zcard(key);

  // Get oldest request timestamp (for accurate reset calculation)
  pipeline.zrange(key, 0, 0, 'WITHSCORES');

  // Set TTL on the key
  pipeline.pexpire(key, windowMs);

  const results = await pipeline.exec();
  const count = (results?.[2]?.[1] as number) || 0;

  // Calculate reset time based on oldest request in window
  // The oldest request expires at (oldest_timestamp + windowMs)
  const oldestResult = results?.[3]?.[1] as string[] | undefined;
  let resetAt: Date;

  if (oldestResult && oldestResult.length >= 2) {
    // [member, score] format - score is the timestamp
    const oldestTimestamp = parseInt(oldestResult[1], 10);
    resetAt = new Date(oldestTimestamp + windowMs);
  } else {
    // Fallback: window resets after windowMs from now
    resetAt = new Date(now + windowMs);
  }

  const remaining = Math.max(0, limit - count);

  if (count > limit) {
    return {
      allowed: false,
      remaining: 0,
      resetAt,
      limit,
    };
  }

  return {
    allowed: true,
    remaining,
    resetAt,
    limit,
  };
}

/**
 * Enforce rate limit and throw RateLimitError if exceeded.
 */
export async function enforceRateLimit(
  orgId: string,
  plan: string,
  window: RateLimitWindow = 'minute'
): Promise<RateLimitResult> {
  const result = await checkRateLimit(orgId, plan, window);

  if (!result.allowed) {
    const retryAfter = Math.ceil((result.resetAt.getTime() - Date.now()) / 1000);
    throw new RateLimitError(retryAfter);
  }

  return result;
}

/**
 * Get current rate limit status without incrementing the counter.
 */
export async function getRateLimitStatus(
  orgId: string,
  plan: string,
  window: RateLimitWindow = 'minute'
): Promise<RateLimitResult> {
  const limits = getPlanLimits(plan);
  // Daily limit derived from included messages (includedMessages / 30)
  const dailyLimit = limits.includedMessages === -1 ? -1 : Math.ceil(limits.includedMessages / 30);
  const limit = window === 'minute' ? limits.requestsPerMinute : dailyLimit;
  const windowMs = WINDOW_MS[window];

  if (isUnlimited(limit)) {
    return {
      allowed: true,
      remaining: -1,
      resetAt: new Date(),
      limit: -1,
    };
  }

  const client = getRedis();
  const key = `ratelimit:${window}:${orgId}`;
  const now = Date.now();
  const windowStart = now - windowMs;

  // Use pipeline for count and oldest timestamp
  const pipeline = client.pipeline();
  pipeline.zcount(key, windowStart, now);
  pipeline.zrange(key, 0, 0, 'WITHSCORES');

  const results = await pipeline.exec();
  const count = (results?.[0]?.[1] as number) || 0;

  // Calculate reset time based on oldest request in window
  const oldestResult = results?.[1]?.[1] as string[] | undefined;
  let resetAt: Date;

  if (oldestResult && oldestResult.length >= 2) {
    const oldestTimestamp = parseInt(oldestResult[1], 10);
    resetAt = new Date(oldestTimestamp + windowMs);
  } else {
    resetAt = new Date(now + windowMs);
  }

  const remaining = Math.max(0, limit - count);

  return {
    allowed: count < limit,
    remaining,
    resetAt,
    limit,
  };
}

/**
 * Add rate limit headers to a Response or headers object.
 */
export function addRateLimitHeaders(
  headers: Headers,
  result: RateLimitResult
): void {
  if (result.limit !== -1) {
    headers.set('X-RateLimit-Limit', result.limit.toString());
    headers.set('X-RateLimit-Remaining', result.remaining.toString());
    headers.set('X-RateLimit-Reset', result.resetAt.toISOString());
  }
}

/**
 * Reset rate limit for an organization (for testing/admin use).
 */
export async function resetRateLimit(
  orgId: string,
  window: RateLimitWindow = 'minute'
): Promise<void> {
  const client = getRedis();
  const key = `ratelimit:${window}:${orgId}`;
  await client.del(key);
}

/**
 * Close Redis connection (for graceful shutdown).
 */
export async function closeRateLimiter(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
