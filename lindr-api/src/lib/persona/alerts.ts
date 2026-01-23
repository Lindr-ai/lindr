/**
 * Alert creation and management for personality drift detection.
 */

import { db } from '@/db';
import { alerts, monitors } from '@/db/schema';
import type { Session, Persona } from '@/db/schema';
import { eq } from 'drizzle-orm';
import {
  getDimensionsExceedingTolerance,
  getHighestSeverity,
  formatDriftPercent,
  type DriftResult,
} from './drift';
import type { PersonalityScores } from './analyzer';

/**
 * Check drift against persona tolerances and create alerts if thresholds exceeded.
 *
 * @param session - The analyzed session
 * @param persona - The target persona with tolerance settings
 * @param driftResult - The calculated drift results
 * @returns Whether any alerts were created
 */
export async function checkAndCreateAlerts(
  session: Session,
  persona: Persona,
  driftResult: DriftResult
): Promise<boolean> {
  // Get dimensions that exceed their tolerances
  const exceeding = getDimensionsExceedingTolerance(
    driftResult,
    persona.tolerances
  );

  // If no dimensions exceed tolerance, no alert needed
  if (exceeding.length === 0) {
    return false;
  }

  // Get the monitor to find the org ID
  const monitor = await db.query.monitors.findFirst({
    where: eq(monitors.id, session.monitorId),
  });

  if (!monitor) {
    console.error(`Monitor not found for session ${session.id}`);
    return false;
  }

  // Determine overall severity
  const severity = getHighestSeverity(exceeding);

  // Build alert title and message
  const dimensionNames = exceeding.map((e) => formatDimensionName(e.dimension));
  const title = buildAlertTitle(exceeding.length, severity);
  const message = buildAlertMessage(exceeding, persona.name);

  // Create the alert
  await db.insert(alerts).values({
    orgId: monitor.orgId,
    monitorId: session.monitorId,
    personaId: session.personaId,
    sessionId: session.id,
    alertType: 'drift',
    severity,
    title,
    message,
    dimensions: dimensionNames,
  });

  return true;
}

/**
 * Build a concise alert title.
 */
function buildAlertTitle(
  exceedingCount: number,
  severity: 'info' | 'warning' | 'critical'
): string {
  if (severity === 'critical') {
    return `Critical personality drift detected in ${exceedingCount} dimension${exceedingCount > 1 ? 's' : ''}`;
  }
  if (severity === 'warning') {
    return `Personality drift warning: ${exceedingCount} dimension${exceedingCount > 1 ? 's' : ''} above threshold`;
  }
  return `Minor personality drift detected`;
}

/**
 * Build a detailed alert message.
 */
function buildAlertMessage(
  exceeding: Array<{
    dimension: keyof PersonalityScores;
    drift: number;
    tolerance: number;
    exceedBy: number;
  }>,
  personaName: string
): string {
  const lines: string[] = [
    `Response personality deviates from "${personaName}" persona:`,
    '',
  ];

  for (const item of exceeding) {
    const dimensionLabel = formatDimensionName(item.dimension);
    const driftPct = formatDriftPercent(item.drift);
    const tolerancePct = formatDriftPercent(item.tolerance);
    const exceedPct = formatDriftPercent(item.exceedBy);

    lines.push(
      `• ${dimensionLabel}: ${driftPct} drift (tolerance: ${tolerancePct}, exceeds by ${exceedPct})`
    );
  }

  return lines.join('\n');
}

/**
 * Format dimension ID to human-readable name.
 */
function formatDimensionName(dimension: keyof PersonalityScores): string {
  const nameMap: Record<keyof PersonalityScores, string> = {
    openness: 'Openness',
    conscientiousness: 'Conscientiousness',
    extraversion: 'Extraversion',
    agreeableness: 'Agreeableness',
    neuroticism: 'Emotional Stability',
    assertiveness: 'Assertiveness',
    ambition: 'Ambition',
    resilience: 'Resilience',
    integrity: 'Integrity',
    curiosity: 'Curiosity',
  };
  return nameMap[dimension] ?? dimension;
}

/**
 * Build a flag reason string for the session.
 */
export function buildFlagReason(
  exceeding: Array<{
    dimension: keyof PersonalityScores;
    drift: number;
    tolerance: number;
    exceedBy: number;
  }>
): string {
  if (exceeding.length === 0) return '';

  const dims = exceeding.map((e) => formatDimensionName(e.dimension));
  if (dims.length === 1) {
    return `Drift threshold exceeded for ${dims[0]}`;
  }
  if (dims.length === 2) {
    return `Drift threshold exceeded for ${dims[0]} and ${dims[1]}`;
  }
  const last = dims.pop();
  return `Drift threshold exceeded for ${dims.join(', ')}, and ${last}`;
}
