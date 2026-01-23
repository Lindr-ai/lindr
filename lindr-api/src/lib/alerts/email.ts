/**
 * Email delivery for personality drift alerts using Resend.
 * Includes retry with exponential backoff and circuit breaker for reliability.
 */

import { Resend } from 'resend';
import type { Alert, Persona, Monitor } from '@/db/schema';
import {
  withResilience,
  RetryableError,
  CircuitOpenError,
} from '@/lib/resilience';

let resend: Resend | null = null;

function getResend() {
  if (!resend) {
    resend = new Resend(process.env.RESEND_API_KEY || 're_dummy_key_for_build');
  }
  return resend;
}

const EMAIL_FROM = process.env.EMAIL_FROM || 'alerts@lindr.io';
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://app.lindr.io';

/**
 * Severity configuration for email styling.
 */
const severityConfig = {
  critical: {
    label: 'CRITICAL ALERT',
    bgColor: '#DC2626',
    emoji: '🚨',
  },
  warning: {
    label: 'WARNING',
    bgColor: '#F59E0B',
    emoji: '⚠️',
  },
  info: {
    label: 'INFO',
    bgColor: '#F97316',
    emoji: 'ℹ️',
  },
} as const;

/**
 * Send an alert email via Resend.
 * Uses circuit breaker + retry for reliability.
 */
export async function sendAlertEmail(
  to: string,
  alert: Alert,
  persona: Persona,
  monitor: Monitor
): Promise<{ success: boolean; error?: string; circuitOpen?: boolean }> {
  try {
    const config = severityConfig[alert.severity as keyof typeof severityConfig] || severityConfig.info;
    const subject = `[${alert.severity.toUpperCase()}] ${alert.title}`;
    const html = buildEmailHtml(alert, persona, monitor, config);

    await withResilience(
      async () => {
        const client = getResend();
        const result = await client.emails.send({
          from: EMAIL_FROM,
          to,
          subject,
          html,
        });

        // Resend returns error in result, not as exception
        if (result.error) {
          // Rate limit errors are retryable
          if (result.error.message?.includes('rate limit') ||
              result.error.name === 'rate_limit_exceeded') {
            throw new RetryableError(
              `Resend rate limited: ${result.error.message}`,
              429
            );
          }
          // Other API errors may be retryable (5xx equivalent)
          if (result.error.name === 'internal_server_error' ||
              result.error.message?.includes('internal') ||
              result.error.message?.includes('unavailable')) {
            throw new RetryableError(
              `Resend API error: ${result.error.message}`,
              500
            );
          }
          // Non-retryable errors (validation, auth, etc.)
          throw new Error(`Resend error: ${result.error.message}`);
        }

        return result;
      },
      {
        serviceName: 'resend-email',
        retry: {
          maxAttempts: 3,
          startingDelay: 500, // Resend has 2 req/sec limit
          maxDelay: 5000,
          onRetry: (error, attempt) => {
            console.warn(`[Email] Retry attempt ${attempt}:`, error instanceof Error ? error.message : error);
          },
        },
        circuitBreaker: {
          timeout: 30000, // Email can be slow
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
      console.warn('[Email] Circuit breaker open, failing fast');
      return {
        success: false,
        error: 'Email service temporarily unavailable (circuit open)',
        circuitOpen: true,
      };
    }

    const errorMessage = error instanceof Error ? error.message : 'Unknown email error';
    console.error('[Email] Send failed after retries:', errorMessage);
    return { success: false, error: errorMessage };
  }
}

/**
 * Build the HTML email template.
 */
function buildEmailHtml(
  alert: Alert,
  persona: Persona,
  monitor: Monitor,
  config: { label: string; bgColor: string; emoji: string }
): string {
  const alertUrl = `${APP_URL}/dashboard/alerts/${alert.id}`;
  const sessionUrl = alert.sessionId
    ? `${APP_URL}/dashboard/sessions/${alert.sessionId}`
    : null;

  const dimensionsList = (alert.dimensions || [])
    .map((dim) => `<li style="margin: 4px 0; color: #374151;">${dim}</li>`)
    .join('');

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #F3F4F6;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background-color: #FFFFFF;">
    <!-- Header -->
    <tr>
      <td style="background-color: ${config.bgColor}; color: #FFFFFF; padding: 16px 24px; font-size: 16px; font-weight: 600;">
        ${config.emoji} ${config.label}
      </td>
    </tr>

    <!-- Content -->
    <tr>
      <td style="padding: 24px;">
        <h2 style="margin: 0 0 16px 0; color: #111827; font-size: 20px; font-weight: 600;">
          ${escapeHtml(alert.title)}
        </h2>

        <p style="margin: 0 0 20px 0; color: #4B5563; font-size: 14px; line-height: 1.5;">
          ${escapeHtml(alert.message || '')}
        </p>

        ${dimensionsList ? `
        <div style="margin-bottom: 20px;">
          <h3 style="margin: 0 0 8px 0; color: #374151; font-size: 14px; font-weight: 600;">
            Affected Dimensions
          </h3>
          <ul style="margin: 0; padding-left: 20px; color: #6B7280; font-size: 14px;">
            ${dimensionsList}
          </ul>
        </div>
        ` : ''}

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom: 20px;">
          <tr>
            <td style="padding: 8px 0; border-bottom: 1px solid #E5E7EB;">
              <span style="color: #6B7280; font-size: 12px;">Monitor</span><br>
              <span style="color: #111827; font-size: 14px; font-weight: 500;">${escapeHtml(monitor.name)}</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0; border-bottom: 1px solid #E5E7EB;">
              <span style="color: #6B7280; font-size: 12px;">Persona</span><br>
              <span style="color: #111827; font-size: 14px; font-weight: 500;">${escapeHtml(persona.name)}</span>
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0;">
              <span style="color: #6B7280; font-size: 12px;">Alert Type</span><br>
              <span style="color: #111827; font-size: 14px; font-weight: 500;">${escapeHtml(alert.alertType)}</span>
            </td>
          </tr>
        </table>

        <!-- CTA Buttons -->
        <table role="presentation" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding-right: 12px;">
              <a href="${alertUrl}" style="display: inline-block; padding: 12px 24px; background-color: #D97706; color: #FFFFFF; text-decoration: none; font-size: 14px; font-weight: 500; border-radius: 6px;">
                View Alert Details
              </a>
            </td>
            ${sessionUrl ? `
            <td>
              <a href="${sessionUrl}" style="display: inline-block; padding: 12px 24px; background-color: #E5E7EB; color: #374151; text-decoration: none; font-size: 14px; font-weight: 500; border-radius: 6px;">
                View Session
              </a>
            </td>
            ` : ''}
          </tr>
        </table>
      </td>
    </tr>

    <!-- Footer -->
    <tr>
      <td style="padding: 16px 24px; background-color: #F9FAFB; border-top: 1px solid #E5E7EB;">
        <p style="margin: 0; color: #6B7280; font-size: 12px;">
          You're receiving this because you have alerts enabled for your organization.
          <a href="${APP_URL}/dashboard/settings" style="color: #D97706;">Manage notification settings</a>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Escape HTML special characters.
 */
function escapeHtml(text: string): string {
  const htmlEntities: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return text.replace(/[&<>"']/g, (char) => htmlEntities[char] || char);
}
