/**
 * Distributed locking for cron jobs and critical sections.
 * Uses Redis to prevent duplicate executions in multi-instance deployments.
 */

import { getRedisClient } from '@/lib/redis';

/**
 * In-memory lock store for development/single-instance deployments.
 */
const memoryLocks = new Map<string, { expiresAt: number; owner: string }>();

/**
 * Generate a unique lock owner ID.
 */
function generateOwnerId(): string {
  return `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Lock acquisition result.
 */
export interface LockResult {
  acquired: boolean;
  owner: string;
  release: () => Promise<void>;
}

/**
 * Options for acquiring a lock.
 */
export interface LockOptions {
  /** Lock TTL in milliseconds (default: 60000 = 1 minute) */
  ttlMs?: number;
  /** Maximum time to wait for lock acquisition in milliseconds (default: 0 = no wait) */
  waitMs?: number;
  /** Retry interval when waiting for lock in milliseconds (default: 100) */
  retryIntervalMs?: number;
}

const DEFAULT_LOCK_OPTIONS: Required<LockOptions> = {
  ttlMs: 60000,
  waitMs: 0,
  retryIntervalMs: 100,
};

/**
 * Acquire a distributed lock.
 *
 * @example
 * ```ts
 * const lock = await acquireLock('cron:daily-aggregation', { ttlMs: 600000 });
 * if (!lock.acquired) {
 *   console.log('Job already running on another instance');
 *   return;
 * }
 *
 * try {
 *   await performDailyAggregation();
 * } finally {
 *   await lock.release();
 * }
 * ```
 */
export async function acquireLock(
  lockKey: string,
  options: LockOptions = {}
): Promise<LockResult> {
  const opts = { ...DEFAULT_LOCK_OPTIONS, ...options };
  const owner = generateOwnerId();
  const redis = getRedisClient();

  const prefixedKey = `lock:${lockKey}`;

  // Redis-based locking
  if (redis) {
    const startTime = Date.now();

    while (true) {
      // Try to acquire lock with NX (only if not exists) and PX (expiry in ms)
      const result = await redis.set(prefixedKey, owner, 'PX', opts.ttlMs, 'NX');

      if (result === 'OK') {
        return {
          acquired: true,
          owner,
          release: async () => {
            // Only release if we still own the lock (Lua script for atomicity)
            const script = `
              if redis.call("get", KEYS[1]) == ARGV[1] then
                return redis.call("del", KEYS[1])
              else
                return 0
              end
            `;
            await redis.eval(script, 1, prefixedKey, owner);
          },
        };
      }

      // Lock not acquired - check if we should wait
      const elapsed = Date.now() - startTime;
      if (opts.waitMs === 0 || elapsed >= opts.waitMs) {
        return {
          acquired: false,
          owner,
          release: async () => {},
        };
      }

      // Wait before retrying
      await new Promise((resolve) => setTimeout(resolve, opts.retryIntervalMs));
    }
  }

  // In-memory locking (fallback for single-instance or development)
  const now = Date.now();

  // Clean up expired locks
  for (const [key, lock] of memoryLocks) {
    if (lock.expiresAt < now) {
      memoryLocks.delete(key);
    }
  }

  const startTime = now;

  while (true) {
    const existing = memoryLocks.get(prefixedKey);
    const currentTime = Date.now();

    if (!existing || existing.expiresAt < currentTime) {
      // Lock is available
      memoryLocks.set(prefixedKey, {
        expiresAt: currentTime + opts.ttlMs,
        owner,
      });

      return {
        acquired: true,
        owner,
        release: async () => {
          const lock = memoryLocks.get(prefixedKey);
          if (lock && lock.owner === owner) {
            memoryLocks.delete(prefixedKey);
          }
        },
      };
    }

    // Lock not acquired - check if we should wait
    const elapsed = currentTime - startTime;
    if (opts.waitMs === 0 || elapsed >= opts.waitMs) {
      return {
        acquired: false,
        owner,
        release: async () => {},
      };
    }

    // Wait before retrying
    await new Promise((resolve) => setTimeout(resolve, opts.retryIntervalMs));
  }
}

/**
 * Execute a function with a distributed lock.
 * Automatically acquires and releases the lock.
 *
 * @example
 * ```ts
 * const result = await withLock(
 *   'cron:daily-aggregation',
 *   async () => {
 *     return await performDailyAggregation();
 *   },
 *   { ttlMs: 600000 }
 * );
 *
 * if (result.skipped) {
 *   console.log('Job already running');
 * }
 * ```
 */
export async function withLock<T>(
  lockKey: string,
  fn: () => Promise<T>,
  options: LockOptions = {}
): Promise<{ result?: T; skipped: boolean; error?: Error }> {
  const lock = await acquireLock(lockKey, options);

  if (!lock.acquired) {
    return { skipped: true };
  }

  try {
    const result = await fn();
    return { result, skipped: false };
  } catch (error) {
    return {
      skipped: false,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  } finally {
    await lock.release();
  }
}

/**
 * Extend a lock's TTL (for long-running operations).
 */
export async function extendLock(
  lockKey: string,
  owner: string,
  additionalTtlMs: number
): Promise<boolean> {
  const redis = getRedisClient();
  const prefixedKey = `lock:${lockKey}`;

  if (redis) {
    // Lua script to extend only if we own the lock
    const script = `
      if redis.call("get", KEYS[1]) == ARGV[1] then
        return redis.call("pexpire", KEYS[1], ARGV[2])
      else
        return 0
      end
    `;
    const result = await redis.eval(script, 1, prefixedKey, owner, additionalTtlMs);
    return result === 1;
  }

  // In-memory
  const lock = memoryLocks.get(prefixedKey);
  if (lock && lock.owner === owner) {
    lock.expiresAt = Date.now() + additionalTtlMs;
    return true;
  }
  return false;
}

/**
 * Check if a lock is currently held.
 */
export async function isLocked(lockKey: string): Promise<boolean> {
  const redis = getRedisClient();
  const prefixedKey = `lock:${lockKey}`;

  if (redis) {
    const exists = await redis.exists(prefixedKey);
    return exists === 1;
  }

  // In-memory
  const lock = memoryLocks.get(prefixedKey);
  return lock !== undefined && lock.expiresAt > Date.now();
}

/**
 * Force release a lock (admin operation).
 * Use with caution - may cause race conditions if the original holder is still running.
 */
export async function forceReleaseLock(lockKey: string): Promise<void> {
  const redis = getRedisClient();
  const prefixedKey = `lock:${lockKey}`;

  if (redis) {
    await redis.del(prefixedKey);
  } else {
    memoryLocks.delete(prefixedKey);
  }
}

/**
 * Get information about a lock.
 */
export async function getLockInfo(
  lockKey: string
): Promise<{ locked: boolean; owner?: string; ttlMs?: number } | null> {
  const redis = getRedisClient();
  const prefixedKey = `lock:${lockKey}`;

  if (redis) {
    const [owner, ttl] = await Promise.all([
      redis.get(prefixedKey),
      redis.pttl(prefixedKey),
    ]);

    if (!owner) return { locked: false };
    return { locked: true, owner, ttlMs: ttl > 0 ? ttl : undefined };
  }

  // In-memory
  const lock = memoryLocks.get(prefixedKey);
  if (!lock || lock.expiresAt < Date.now()) {
    return { locked: false };
  }
  return {
    locked: true,
    owner: lock.owner,
    ttlMs: lock.expiresAt - Date.now(),
  };
}
