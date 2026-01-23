/**
 * Slack webhook delivery for personality drift alerts.
 * Includes retry with exponential backoff and circuit breaker for reliability.
 */

import type { Alert, Persona, Monitor } from '@/db/schema';
import {
  withResilience,
  RetryableError,
  isRetryableStatusCode,
  CircuitOpenError,
} from '@/lib/resilience';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://app.lindr.io';

/**
 * Severity configuration for Slack formatting.
 */
const severityConfig = {
  critical: {
    emoji: '🚨',
    color: '#DC2626',
    label: 'Critical Drift Alert',
  },
  warning: {
    emoji: '⚠️',
    color: '#F59E0B',
    label: 'Drift Warning',
  },
  info: {
    emoji: 'ℹ️',
    color: '#F97316',
    label: 'Drift Notice',
  },
} as const;

/**
 * Slack Block Kit message structure.
 */
interface SlackBlock {
  type: string;
  text?: { type: string; text: string; emoji?: boolean };
  fields?: Array<{ type: string; text: string }>;
  elements?: Array<{
    type: string;
    text?: { type: string; text: string; emoji?: boolean };
    url?: string;
    style?: string;
  }>;
  accessory?: {
    type: string;
    text: { type: string; text: string; emoji?: boolean };
    url: string;
  };
}

interface SlackMessage {
  blocks: SlackBlock[];
  attachments?: Array<{ color: string }>;
}

/**
 * Send an alert to Slack via webhook.
 * Uses circuit breaker + retry for reliability.
 */
export async function sendSlackAlert(
  webhookUrl: string,
  alert: Alert,
  persona: Persona,
  monitor: Monitor
): Promise<{ success: boolean; error?: string; circuitOpen?: boolean }> {
  try {
    const message = buildSlackMessage(alert, persona, monitor);

    await withResilience(
      async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10000);

        try {
          const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(message),
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          if (!response.ok) {
            const text = await response.text().catch(() => '');
            // Throw retryable error for 429 and 5xx
            if (isRetryableStatusCode(response.status)) {
              const retryAfter = response.headers.get('Retry-After');
              throw new RetryableError(
                `Slack webhook failed: ${response.status} - ${text}`,
                response.status,
                retryAfter ? parseInt(retryAfter, 10) : undefined
              );
            }
            // Non-retryable error
            throw new Error(`Slack webhook failed: ${response.status} - ${text}`);
          }

          return response;
        } catch (error) {
          clearTimeout(timeoutId);
          throw error;
        }
      },
      {
        serviceName: 'slack-webhook',
        retry: {
          maxAttempts: 3,
          startingDelay: 1000,
          maxDelay: 10000,
          onRetry: (error, attempt) => {
            console.warn(`[Slack] Retry attempt ${attempt}:`, error instanceof Error ? error.message : error);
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
      console.warn('[Slack] Circuit breaker open, failing fast');
      return {
        success: false,
        error: 'Slack service temporarily unavailable (circuit open)',
        circuitOpen: true,
      };
    }

    const errorMessage = error instanceof Error ? error.message : 'Unknown Slack error';
    console.error('[Slack] Send failed after retries:', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * Build the Slack Block Kit message.
 */
function buildSlackMessage(
  alert: Alert,
  persona: Persona,
  monitor: Monitor
): SlackMessage {
  const config = severityConfig[alert.severity as keyof typeof severityConfig] || severityConfig.info;
  const alertUrl = `${APP_URL}/dashboard/alerts/${alert.id}`;
  const dimensions = alert.dimensions || [];

  const blocks: SlackBlock[] = [
    // Header
    {
      type: 'header',
      text: {
        type: 'plain_text',
        text: `${config.emoji} ${config.label}`,
        emoji: true,
      },
    },

    // Context line with persona and monitor
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `*${persona.name}* on ${monitor.name}`,
      },
    },

    // Alert details
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: alert.message || alert.title,
      },
    },
  ];

  // Add dimension fields if present
  if (dimensions.length > 0) {
    const fields = dimensions.slice(0, 10).map((dim) => ({
      type: 'mrkdwn',
      text: `*Dimension:*\n${dim}`,
    }));

    // Slack fields max is 10, and they display in pairs
    blocks.push({
      type: 'section',
      fields,
    });
  }

  // Divider
  blocks.push({ type: 'divider' });

  // Action buttons
  blocks.push({
    type: 'actions',
    elements: [
      {
        type: 'button',
        text: {
          type: 'plain_text',
          text: 'View Alert',
          emoji: true,
        },
        url: alertUrl,
        style: 'primary',
      },
      {
        type: 'button',
        text: {
          type: 'plain_text',
          text: 'Open Dashboard',
          emoji: true,
        },
        url: `${APP_URL}/dashboard/alerts`,
      },
    ],
  });

  // Context footer
  blocks.push({
    type: 'context' as string,
    elements: [
      {
        type: 'mrkdwn',
        text: alert.sessionId 
          ? `*Monitor:* ${monitor.name} | <${APP_URL}/dashboard/sessions?id=${alert.sessionId}|View Session Details>`
          : `*Monitor:* ${monitor.name}`,
      },
    ],
  } as any);

  return {
    blocks,
    attachments: [{ color: config.color }],
  };
}
