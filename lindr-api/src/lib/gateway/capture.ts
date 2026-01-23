import { db } from '@/db';
import { sessions, monitors } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { enqueueAnalysis } from '@/lib/queue';

const MAX_PAYLOAD_SIZE = 10 * 1024; // 10KB max for each payload

export interface CaptureRequest {
  messages?: Array<{ role: string; content: string }>;
  prompt?: string;
  model?: string;
  [key: string]: unknown;
}

export interface CaptureResponse {
  content?: string;
  model?: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
  };
  [key: string]: unknown;
}

export interface CaptureOptions {
  monitorId: string;
  personaId?: string;
  request: CaptureRequest;
  response: CaptureResponse;
  latencyMs: number;
}

/**
 * Truncate a payload to the maximum size
 */
function truncatePayload<T>(payload: T, maxSize: number = MAX_PAYLOAD_SIZE): T {
  const json = JSON.stringify(payload);
  if (json.length <= maxSize) {
    return payload;
  }

  // For request payloads, truncate message content
  if (typeof payload === 'object' && payload !== null) {
    const truncated = { ...payload } as Record<string, unknown>;

    if (Array.isArray(truncated.messages)) {
      truncated.messages = truncated.messages.map((msg: { role: string; content: string }) => ({
        role: msg.role,
        content: msg.content?.substring(0, 500) + (msg.content?.length > 500 ? '...[truncated]' : ''),
      }));
    }

    if (typeof truncated.prompt === 'string' && truncated.prompt.length > 1000) {
      truncated.prompt = truncated.prompt.substring(0, 1000) + '...[truncated]';
    }

    if (typeof truncated.content === 'string' && truncated.content.length > 2000) {
      truncated.content = truncated.content.substring(0, 2000) + '...[truncated]';
    }

    return truncated as T;
  }

  return payload;
}

/**
 * Calculate total token count from usage
 */
function calculateTokenCount(usage?: { prompt_tokens: number; completion_tokens: number }): number | null {
  if (!usage) return null;
  return (usage.prompt_tokens ?? 0) + (usage.completion_tokens ?? 0);
}

/**
 * Capture a session request/response pair for analysis
 */
export async function captureSession(options: CaptureOptions): Promise<string> {
  const { monitorId, personaId, request, response, latencyMs } = options;

  // Truncate payloads to max size
  const truncatedRequest = truncatePayload({
    messages: request.messages,
    prompt: request.prompt,
    model: request.model,
  });

  const truncatedResponse = truncatePayload({
    content: response.content,
    model: response.model,
    usage: response.usage,
  });

  const tokenCount = calculateTokenCount(response.usage);

  // Insert session record
  const [session] = await db
    .insert(sessions)
    .values({
      monitorId,
      personaId: personaId || null,
      requestPayload: truncatedRequest,
      responsePayload: truncatedResponse,
      personalityScores: null, // Filled by analysis worker
      driftScore: null, // Filled by analysis worker
      driftDetails: null, // Filled by analysis worker
      flagged: false,
      flagReason: null,
      latencyMs,
      tokenCount,
    })
    .returning();

  // Update monitor stats (fire and forget)
  updateMonitorStats(monitorId).catch((err) =>
    console.error('Failed to update monitor stats:', err)
  );

  return session.id;
}

/**
 * Update monitor statistics after capturing a session
 */
async function updateMonitorStats(monitorId: string): Promise<void> {
  await db
    .update(monitors)
    .set({
      lastActiveAt: new Date(),
      requestCount: sql`${monitors.requestCount} + 1`,
    })
    .where(eq(monitors.id, monitorId));
}

/**
 * Determine if a request should be captured based on sampling rate
 */
export function shouldCapture(samplingRate: number): boolean {
  if (samplingRate >= 1.0) return true;
  if (samplingRate <= 0) return false;
  return Math.random() < samplingRate;
}

/**
 * Queue a session for async personality analysis.
 * Uses BullMQ for reliable job processing with retries.
 */
export async function queueForAnalysis(sessionId: string): Promise<void> {
  try {
    await enqueueAnalysis(sessionId);
  } catch (error) {
    // Log but don't fail - session can still be processed manually if needed
    console.error(`[Gateway] Failed to enqueue session ${sessionId}:`, error);
  }
}
