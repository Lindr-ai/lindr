/**
 * Redis client singleton for ephemeral result storage.
 * Used for async analyze job results with TTL.
 */

import { Redis } from 'ioredis';

let redis: Redis | null = null;

/**
 * Get or create the Redis client singleton.
 * Uses the same REDIS_URL as BullMQ.
 * Throws if REDIS_URL is not set.
 */
export function getRedis(): Redis {
  if (!redis) {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      throw new Error('REDIS_URL is required');
    }
    redis = new Redis(redisUrl);
  }
  return redis;
}

/**
 * Get the Redis client singleton, returning null if Redis is unavailable.
 * Used by optional features like distributed locking that can fall back to in-memory.
 */
export function getRedisClient(): Redis | null {
  if (!redis) {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      return null;
    }
    try {
      redis = new Redis(redisUrl);
    } catch {
      return null;
    }
  }
  return redis;
}

/**
 * Close the Redis connection gracefully.
 */
export async function closeRedis(): Promise<void> {
  if (redis) {
    await redis.quit();
    redis = null;
  }
}
