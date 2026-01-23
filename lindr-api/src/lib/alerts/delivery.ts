/**
 * Alert delivery orchestration.
 * Coordinates delivery across email, Slack, and custom webhooks.
 */

import { db } from '@/db';
import { alerts, organizations, personas, monitors } from '@/db/schema';
import type { Alert, Organization, Persona, Monitor } from '@/db/schema';
import { eq, and, isNull, gte } from 'drizzle-orm';
import { sendAlertEmail } from './email';
import { sendSlackAlert } from './slack';
import { sendWebhookAlert } from './webhook';

/**
 * Result of a single channel delivery attempt.
 */
interface ChannelDeliveryResult {
  channel: 'email' | 'slack' | 'webhook';
  success: boolean;
  error?: string;
}

/**
 * Result of delivering an alert across all channels.
 */
export interface DeliveryResult {
  alertId: string;
  success: boolean;
  channels: ChannelDeliveryResult[];
}

/**
 * Deliver an alert via all enabled channels for the organization.
 */
export async function deliverAlert(
  alert: Alert,
  org: Organization
): Promise<DeliveryResult> {
  const settings = org.settings || {};
  const channels: ChannelDeliveryResult[] = [];

  // Fetch related persona and monitor
  const [persona, monitor] = await Promise.all([
    alert.personaId
      ? db.query.personas.findFirst({
          where: eq(personas.id, alert.personaId),
        })
      : null,
    alert.monitorId
      ? db.query.monitors.findFirst({
          where: eq(monitors.id, alert.monitorId),
        })
      : null,
  ]);

  // Use fallback values if persona or monitor not found
  const personaData: Persona = persona || createFallbackPersona(alert);
  const monitorData: Monitor = monitor || createFallbackMonitor(alert);

  // Email delivery
  if (settings.emailAlertsEnabled && settings.alertEmail) {
    const result = await sendAlertEmail(
      settings.alertEmail,
      alert,
      personaData,
      monitorData
    );
    channels.push({
      channel: 'email',
      success: result.success,
      error: result.error,
    });
  }

  // Slack delivery
  if (settings.slackAlertsEnabled && settings.slackWebhook) {
    const result = await sendSlackAlert(
      settings.slackWebhook,
      alert,
      personaData,
      monitorData
    );
    channels.push({
      channel: 'slack',
      success: result.success,
      error: result.error,
    });
  }

  // Custom webhook delivery
  if (settings.webhookAlertsEnabled && settings.customWebhook) {
    const result = await sendWebhookAlert(
      settings.customWebhook,
      alert,
      personaData,
      monitorData,
      { headers: settings.customWebhookHeaders }
    );
    channels.push({
      channel: 'webhook',
      success: result.success,
      error: result.error,
    });
  }

  // Update alert with delivery status
  const successfulChannels = channels
    .filter((c) => c.success)
    .map((c) => c.channel);

  if (channels.length > 0) {
    await db
      .update(alerts)
      .set({
        deliveredAt: new Date(),
        deliveryChannels: successfulChannels,
      })
      .where(eq(alerts.id, alert.id));
  }

  return {
    alertId: alert.id,
    success: channels.every((c) => c.success) || channels.length === 0,
    channels,
  };
}

/**
 * Process all pending alerts (not yet delivered) from the last N minutes.
 */
export async function processPendingAlerts(
  minutesBack: number = 5
): Promise<DeliveryResult[]> {
  const cutoffTime = new Date(Date.now() - minutesBack * 60 * 1000);

  // Find undelivered alerts created within the time window
  const pendingAlerts = await db.query.alerts.findMany({
    where: and(
      isNull(alerts.deliveredAt),
      gte(alerts.createdAt, cutoffTime)
    ),
  });

  if (pendingAlerts.length === 0) {
    return [];
  }

  const results: DeliveryResult[] = [];

  // Group alerts by org for efficient org lookup
  const alertsByOrg = new Map<string, Alert[]>();
  for (const alert of pendingAlerts) {
    const existing = alertsByOrg.get(alert.orgId) || [];
    existing.push(alert);
    alertsByOrg.set(alert.orgId, existing);
  }

  // Process each org's alerts
  for (const [orgId, orgAlerts] of alertsByOrg) {
    const org = await db.query.organizations.findFirst({
      where: eq(organizations.id, orgId),
    });

    if (!org) {
      console.error(`Organization not found: ${orgId}`);
      for (const alert of orgAlerts) {
        results.push({
          alertId: alert.id,
          success: false,
          channels: [],
        });
      }
      continue;
    }

    // Check if any delivery channels are enabled
    const settings = org.settings || {};
    const hasEnabledChannels =
      (settings.emailAlertsEnabled && settings.alertEmail) ||
      (settings.slackAlertsEnabled && settings.slackWebhook) ||
      (settings.webhookAlertsEnabled && settings.customWebhook);

    if (!hasEnabledChannels) {
      // Mark as delivered with no channels (to avoid reprocessing)
      for (const alert of orgAlerts) {
        await db
          .update(alerts)
          .set({
            deliveredAt: new Date(),
            deliveryChannels: [],
          })
          .where(eq(alerts.id, alert.id));

        results.push({
          alertId: alert.id,
          success: true,
          channels: [],
        });
      }
      continue;
    }

    // Deliver each alert
    for (const alert of orgAlerts) {
      const result = await deliverAlert(alert, org);
      results.push(result);
    }
  }

  return results;
}

/**
 * Create a fallback persona when the real one isn't found.
 */
function createFallbackPersona(alert: Alert): Persona {
  return {
    id: alert.personaId || 'unknown',
    orgId: alert.orgId,
    projectId: null,
    name: 'Unknown Persona',
    description: null,
    dimensions: {
      openness: 50,
      conscientiousness: 50,
      extraversion: 50,
      agreeableness: 50,
      neuroticism: 50,
      assertiveness: 50,
      ambition: 50,
      resilience: 50,
      integrity: 50,
      curiosity: 50,
    },
    tolerances: null,
    isDefault: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

/**
 * Create a fallback monitor when the real one isn't found.
 */
function createFallbackMonitor(alert: Alert): Monitor {
  return {
    id: alert.monitorId || 'unknown',
    orgId: alert.orgId,
    projectId: null,
    personaId: null,
    name: 'Unknown Monitor',
    providerType: 'unknown',
    endpointUrl: null,
    apiKeyEncrypted: null,
    model: null,
    isActive: false,
    samplingRate: 1.0,
    lastActiveAt: null,
    requestCount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}
