/**
 * Analysis queue using Redis Streams.
 * Provides reliable message delivery with consumer groups for personality analysis jobs.
 */

import { getRedisClient } from '@/lib/redis';

const STREAM_KEY = 'lindr:analysis:stream';
const CONSUMER_GROUP = 'analysis-workers';

/**
 * Publish a session ID to the analysis queue.
 * Returns true if successfully queued, false if Redis unavailable.
 */
export async function publishToAnalysisQueue(sessionId: string): Promise<boolean> {
  const redis = getRedisClient();
  if (!redis) {
    return false;
  }

  try {
    await redis.xadd(STREAM_KEY, '*', 'sessionId', sessionId);
    return true;
  } catch (error) {
    console.error('[AnalysisQueue] Failed to publish:', error);
    return false;
  }
}

/**
 * Consume session IDs from the analysis queue.
 * Uses consumer groups to prevent duplicate processing across workers.
 *
 * @param count Maximum number of messages to consume
 * @param consumerId Unique consumer identifier (defaults to 'worker-1')
 * @returns Array of session IDs to process
 */
export async function consumeFromAnalysisQueue(
  count: number = 10,
  consumerId: string = 'worker-1'
): Promise<string[]> {
  const redis = getRedisClient();
  if (!redis) return [];

  try {
    // Ensure consumer group exists (create if not)
    try {
      await redis.xgroup('CREATE', STREAM_KEY, CONSUMER_GROUP, '0', 'MKSTREAM');
    } catch (e: unknown) {
      // Ignore BUSYGROUP error (group already exists)
      const error = e as Error;
      if (!error.message?.includes('BUSYGROUP')) {
        throw e;
      }
    }

    // Read pending messages for this consumer group
    const messages = await redis.xreadgroup(
      'GROUP',
      CONSUMER_GROUP,
      consumerId,
      'COUNT',
      count.toString(),
      'STREAMS',
      STREAM_KEY,
      '>'
    );

    if (!messages || messages.length === 0) return [];

    const sessionIds: string[] = [];
    const ackIds: string[] = [];

    // Parse messages: [[streamKey, [[id, [field, value, ...]], ...]]]
    for (const [, entries] of messages as [string, [string, string[]][]][]) {
      for (const [id, fields] of entries) {
        // Fields come as [key, value, key, value, ...]
        for (let i = 0; i < fields.length; i += 2) {
          if (fields[i] === 'sessionId') {
            sessionIds.push(fields[i + 1]);
            ackIds.push(id);
            break;
          }
        }
      }
    }

    // Acknowledge processed messages
    if (ackIds.length > 0) {
      await redis.xack(STREAM_KEY, CONSUMER_GROUP, ...ackIds);
    }

    return sessionIds;
  } catch (error) {
    console.error('[AnalysisQueue] Failed to consume:', error);
    return [];
  }
}

/**
 * Get the current length of the analysis queue (pending messages).
 */
export async function getQueueLength(): Promise<number> {
  const redis = getRedisClient();
  if (!redis) return 0;

  try {
    const length = await redis.xlen(STREAM_KEY);
    return length;
  } catch {
    return 0;
  }
}

/**
 * Get pending messages count for the consumer group.
 * This shows messages that have been delivered but not acknowledged.
 */
export async function getPendingCount(): Promise<number> {
  const redis = getRedisClient();
  if (!redis) return 0;

  try {
    const info = await redis.xpending(STREAM_KEY, CONSUMER_GROUP);
    if (Array.isArray(info) && info.length > 0) {
      return info[0] as number; // First element is pending count
    }
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Claim and reprocess stale messages (messages that were delivered but not ack'd).
 * Use this to recover from worker crashes.
 *
 * @param minIdleTime Minimum idle time in ms before claiming (default: 5 minutes)
 * @param count Maximum messages to claim
 * @param consumerId Consumer to claim messages for
 */
export async function claimStaleMessages(
  minIdleTime: number = 300000,
  count: number = 10,
  consumerId: string = 'worker-1'
): Promise<string[]> {
  const redis = getRedisClient();
  if (!redis) return [];

  try {
    // Use XAUTOCLAIM to automatically claim stale messages
    const result = await redis.xautoclaim(
      STREAM_KEY,
      CONSUMER_GROUP,
      consumerId,
      minIdleTime,
      '0-0',
      'COUNT',
      count
    );

    if (!result || result.length < 2) return [];

    const sessionIds: string[] = [];
    const messages = result[1] as [string, string[]][];

    for (const [, fields] of messages) {
      for (let i = 0; i < fields.length; i += 2) {
        if (fields[i] === 'sessionId') {
          sessionIds.push(fields[i + 1]);
          break;
        }
      }
    }

    return sessionIds;
  } catch {
    return [];
  }
}

/**
 * Trim old processed messages from the stream.
 * Call periodically to prevent unbounded growth.
 *
 * @param maxLen Maximum stream length to retain
 */
export async function trimStream(maxLen: number = 10000): Promise<number> {
  const redis = getRedisClient();
  if (!redis) return 0;

  try {
    const trimmed = await redis.xtrim(STREAM_KEY, 'MAXLEN', '~', maxLen);
    return trimmed;
  } catch {
    return 0;
  }
}
