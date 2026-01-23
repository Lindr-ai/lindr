/**
 * Generic webhook delivery for custom integrations.
 * Includes retry with exponential backoff and circuit breaker for reliability.
 */

import { createHmac } from 'crypto';
import type { Alert, Persona, Monitor } from '@/db/schema';
import {
  withResilience,
  RetryableError,
  isRetryableStatusCode,
  CircuitOpenError,
} from '@/lib/resilience';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://app.lindr.io';
const WEBHOOK_SECRET = process.env.WEBHOOK_SIGNING_SECRET;

/**
 * Options for webhook delivery.
 */
export interface WebhookOptions {
  headers?: Record<string, string>;
  includeSignature?: boolean;
}

/**
 * Webhook payload structure.
 */
export interface WebhookPayload {
  event: 'alert.created';
  timestamp: string;
  alert: {
    id: string;
    type: string;
    severity: string;
    title: string;
    message: string | null;
    dimensions: string[];
    createdAt: string;
    url: string;
  };
  persona: {
    id: string;
    name: string;
  };
  monitor: {
    id: string;
    name: string;
    providerType: string;
  };
  session: {
    id: string | null;
    url: string | null;
  };
}

/**
 * Send an alert to a custom webhook URL.
 * Uses circuit breaker + retry for reliability.
 * Each unique webhook URL gets its own circuit breaker to isolate failures.
 */
export async function sendWebhookAlert(
  url: string,
  alert: Alert,
  persona: Persona,
  monitor: Monitor,
  options: WebhookOptions = {}
): Promise<{ success: boolean; error?: string; circuitOpen?: boolean }> {
  try {
    const payload = buildWebhookPayload(alert, persona, monitor);
    const body = JSON.stringify(payload);

    // Build headers
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'User-Agent': 'Lindr-Webhook/1.0',
      ...options.headers,
    };

    // Add HMAC signature if enabled and secret is configured
    if (options.includeSignature !== false && WEBHOOK_SECRET) {
      const signature = generateSignature(body, WEBHOOK_SECRET);
      headers['X-Lindr-Signature'] = signature;
      headers['X-Lindr-Timestamp'] = payload.timestamp;
    }

    // Create a unique service name based on webhook URL host
    // This isolates circuit breakers per customer webhook endpoint
    const urlHost = new URL(url).host;
    const serviceName = `webhook:${urlHost}`;

    await withResilience(
      async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        try {
          const response = await fetch(url, {
            method: 'POST',
            headers,
            body,
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          if (!response.ok) {
            const text = await response.text().catch(() => 'No response body');
            // Throw retryable error for 429 and 5xx
            if (isRetryableStatusCode(response.status)) {
              const retryAfter = response.headers.get('Retry-After');
              throw new RetryableError(
                `Webhook failed: ${response.status} - ${text}`,
                response.status,
                retryAfter ? parseInt(retryAfter, 10) : undefined
              );
            }
            // Non-retryable error (4xx except 429)
            throw new Error(`Webhook failed: ${response.status} - ${text}`);
          }

          return response;
        } catch (error) {
          clearTimeout(timeoutId);
          throw error;
        }
      },
      {
        serviceName,
        retry: {
          maxAttempts: 5,
          startingDelay: 1000,
          maxDelay: 30000,
          onRetry: (error, attempt) => {
            console.warn(`[Webhook:${urlHost}] Retry attempt ${attempt}:`, error instanceof Error ? error.message : error);
          },
        },
        circuitBreaker: {
          timeout: 15000,
          errorThresholdPercentage: 50,
          resetTimeout: 60000,
          volumeThreshold: 3,
        },
      }
    );

    return { success: true };
  } catch (error) {
    // Check if circuit breaker is open
    if (error instanceof CircuitOpenError) {
      console.warn(`[Webhook] Circuit breaker open for ${url}`);
      return {
        success: false,
        error: 'Webhook endpoint temporarily unavailable (circuit open)',
        circuitOpen: true,
      };
    }

    const errorMessage = error instanceof Error ? error.message : 'Unknown webhook error';
    console.error('[Webhook] Send failed after retries:', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * Build the webhook payload.
 */
function buildWebhookPayload(
  alert: Alert,
  persona: Persona,
  monitor: Monitor
): WebhookPayload {
  const alertUrl = `${APP_URL}/dashboard/alerts/${alert.id}`;
  const sessionUrl = alert.sessionId
    ? `${APP_URL}/dashboard/sessions/${alert.sessionId}`
    : null;

  return {
    event: 'alert.created',
    timestamp: new Date().toISOString(),
    alert: {
      id: alert.id,
      type: alert.alertType,
      severity: alert.severity,
      title: alert.title,
      message: alert.message,
      dimensions: alert.dimensions || [],
      createdAt: alert.createdAt.toISOString(),
      url: alertUrl,
    },
    persona: {
      id: persona.id,
      name: persona.name,
    },
    monitor: {
      id: monitor.id,
      name: monitor.name,
      providerType: monitor.providerType,
    },
    session: {
      id: alert.sessionId,
      url: sessionUrl,
    },
  };
}

/**
 * Generate HMAC-SHA256 signature for webhook verification.
 */
function generateSignature(payload: string, secret: string): string {
  const hmac = createHmac('sha256', secret);
  hmac.update(payload);
  return `sha256=${hmac.digest('hex')}`;
}

/**
 * Verify a webhook signature (utility for recipients).
 */
export function verifyWebhookSignature(
  payload: string,
  signature: string,
  secret: string
): boolean {
  const expected = generateSignature(payload, secret);
  return timingSafeEqual(signature, expected);
}

/**
 * Timing-safe string comparison to prevent timing attacks.
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }

  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}
