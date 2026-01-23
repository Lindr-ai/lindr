/**
 * Plan enforcement utilities.
 *
 * Checks resource limits and feature access based on organization's plan.
 * In open-source mode, all limits are bypassed.
 */

import { db } from '@/db';
import { organizations, personas, apiKeys, projects } from '@/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { getPlanLimits, isUnlimited, PlanFeatures } from './plans';
import { PlanLimitError, FeatureNotAvailableError } from '../errors';
import { isOpenSourceMode } from '../auth/open';

export interface LimitCheckResult {
  allowed: boolean;
  current: number;
  limit: number;
  reason?: string;
}

/**
 * Get an organization's plan.
 */
export async function getOrganizationPlan(orgId: string): Promise<string> {
  const org = await db.query.organizations.findFirst({
    where: eq(organizations.id, orgId),
    columns: { plan: true },
  });
  return org?.plan || 'starter';
}

/**
 * Check if organization can create another brand voice (formerly persona).
 */
export async function checkPersonaLimit(orgId: string): Promise<LimitCheckResult> {
  const plan = await getOrganizationPlan(orgId);
  const limits = getPlanLimits(plan);

  if (isUnlimited(limits.maxBrandVoices)) {
    return { allowed: true, current: 0, limit: -1 };
  }

  const result = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(personas)
    .where(eq(personas.orgId, orgId));

  const current = result[0]?.count || 0;

  if (current >= limits.maxBrandVoices) {
    return {
      allowed: false,
      current,
      limit: limits.maxBrandVoices,
      reason: `Brand voice limit reached (${current}/${limits.maxBrandVoices}). Upgrade to add more.`,
    };
  }

  return { allowed: true, current, limit: limits.maxBrandVoices };
}

/**
 * Check if organization can run another eval this month.
 * Note: Evals are now effectively unlimited for all plans (uses message-based limits instead).
 */
export async function checkEvalLimit(orgId: string): Promise<LimitCheckResult> {
  // Evals are now unlimited - we use message-based limits instead
  // This function is kept for backwards compatibility
  return { allowed: true, current: 0, limit: -1 };
}

/**
 * Check if organization can create another project.
 */
export async function checkProjectLimit(orgId: string): Promise<LimitCheckResult> {
  const plan = await getOrganizationPlan(orgId);
  const limits = getPlanLimits(plan);

  if (isUnlimited(limits.maxProjects)) {
    return { allowed: true, current: 0, limit: -1 };
  }

  const result = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(projects)
    .where(eq(projects.orgId, orgId));

  const current = result[0]?.count || 0;

  if (current >= limits.maxProjects) {
    return {
      allowed: false,
      current,
      limit: limits.maxProjects,
      reason: `Project limit reached (${current}/${limits.maxProjects}). Upgrade to add more.`,
    };
  }

  return { allowed: true, current, limit: limits.maxProjects };
}

/**
 * Check if organization can create another API key for a project.
 */
export async function checkApiKeyLimit(
  orgId: string,
  projectId: string
): Promise<LimitCheckResult> {
  const plan = await getOrganizationPlan(orgId);
  const limits = getPlanLimits(plan);

  if (isUnlimited(limits.maxApiKeysPerProject)) {
    return { allowed: true, current: 0, limit: -1 };
  }

  const result = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(apiKeys)
    .where(
      and(
        eq(apiKeys.orgId, orgId),
        eq(apiKeys.projectId, projectId)
      )
    );

  const current = result[0]?.count || 0;

  if (current >= limits.maxApiKeysPerProject) {
    return {
      allowed: false,
      current,
      limit: limits.maxApiKeysPerProject,
      reason: `API key limit reached (${current}/${limits.maxApiKeysPerProject}). Upgrade to add more.`,
    };
  }

  return { allowed: true, current, limit: limits.maxApiKeysPerProject };
}

/**
 * Check if organization has access to a specific feature.
 */
export async function checkFeatureAccess(
  orgId: string,
  feature: keyof PlanFeatures['features']
): Promise<boolean> {
  const plan = await getOrganizationPlan(orgId);
  const limits = getPlanLimits(plan);
  return limits.features[feature];
}

/**
 * Enforce persona limit - throws PlanLimitError if exceeded.
 * Bypassed in open-source mode.
 */
export async function enforcePersonaLimit(orgId: string): Promise<void> {
  if (isOpenSourceMode()) return; // No limits in open-source mode
  const result = await checkPersonaLimit(orgId);
  if (!result.allowed) {
    throw new PlanLimitError('Personas', result.limit, result.current);
  }
}

/**
 * Enforce eval limit - throws PlanLimitError if exceeded.
 * Bypassed in open-source mode.
 */
export async function enforceEvalLimit(orgId: string): Promise<void> {
  if (isOpenSourceMode()) return; // No limits in open-source mode
  const result = await checkEvalLimit(orgId);
  if (!result.allowed) {
    throw new PlanLimitError('Monthly evaluations', result.limit, result.current);
  }
}

/**
 * Enforce project limit - throws PlanLimitError if exceeded.
 * Bypassed in open-source mode.
 */
export async function enforceProjectLimit(orgId: string): Promise<void> {
  if (isOpenSourceMode()) return; // No limits in open-source mode
  const result = await checkProjectLimit(orgId);
  if (!result.allowed) {
    throw new PlanLimitError('Projects', result.limit, result.current);
  }
}

/**
 * Enforce API key limit per project - throws PlanLimitError if exceeded.
 * Bypassed in open-source mode.
 */
export async function enforceApiKeyLimit(orgId: string, projectId: string): Promise<void> {
  if (isOpenSourceMode()) return; // No limits in open-source mode
  const result = await checkApiKeyLimit(orgId, projectId);
  if (!result.allowed) {
    throw new PlanLimitError('API keys', result.limit, result.current);
  }
}

/**
 * Check if organization can create another API key (org-level, not project-specific).
 * Uses maxApiKeysPerProject * maxProjects as a reasonable org limit.
 */
export async function checkOrgApiKeyLimit(orgId: string): Promise<LimitCheckResult> {
  const plan = await getOrganizationPlan(orgId);
  const limits = getPlanLimits(plan);

  // Calculate org-level limit: per-project limit * max projects
  // For unlimited plans, return unlimited
  if (isUnlimited(limits.maxApiKeysPerProject) || isUnlimited(limits.maxProjects)) {
    return { allowed: true, current: 0, limit: -1 };
  }

  const orgLimit = limits.maxApiKeysPerProject * limits.maxProjects;

  const result = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(apiKeys)
    .where(eq(apiKeys.orgId, orgId));

  const current = result[0]?.count || 0;

  if (current >= orgLimit) {
    return {
      allowed: false,
      current,
      limit: orgLimit,
      reason: `API key limit reached (${current}/${orgLimit}). Upgrade to add more.`,
    };
  }

  return { allowed: true, current, limit: orgLimit };
}

/**
 * Enforce API key limit (org-level) - throws PlanLimitError if exceeded.
 * Bypassed in open-source mode.
 */
export async function enforceOrgApiKeyLimit(orgId: string): Promise<void> {
  if (isOpenSourceMode()) return; // No limits in open-source mode
  const result = await checkOrgApiKeyLimit(orgId);
  if (!result.allowed) {
    throw new PlanLimitError('API keys', result.limit, result.current);
  }
}

/**
 * Enforce feature access - throws FeatureNotAvailableError if not available.
 * Bypassed in open-source mode.
 */
export async function enforceFeatureAccess(
  orgId: string,
  feature: keyof PlanFeatures['features'],
  featureDisplayName?: string
): Promise<void> {
  if (isOpenSourceMode()) return; // All features available in open-source mode
  const hasAccess = await checkFeatureAccess(orgId, feature);
  if (!hasAccess) {
    const displayName = featureDisplayName || feature.replace(/([A-Z])/g, ' $1').trim();
    throw new FeatureNotAvailableError(displayName, 'Team');
  }
}

/**
 * Get usage summary for an organization.
 */
export async function getUsageSummary(orgId: string): Promise<{
  plan: string;
  personas: LimitCheckResult;
  evalsThisMonth: LimitCheckResult;
  projects: LimitCheckResult;
}> {
  const plan = await getOrganizationPlan(orgId);
  const [personas, evalsThisMonth, projects] = await Promise.all([
    checkPersonaLimit(orgId),
    checkEvalLimit(orgId),
    checkProjectLimit(orgId),
  ]);

  return {
    plan,
    personas,
    evalsThisMonth,
    projects,
  };
}
