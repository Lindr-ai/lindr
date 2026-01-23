/**
 * Plan configuration for Lindr subscription tiers.
 *
 * Simplified 2-tier model:
 * - Free: 10K messages/month, 1 monitor, 1 brand voice
 * - Pro: 100K messages/month + $5 per 10K overage, unlimited monitors/brand voices
 *
 * Enterprise is handled as custom (contact sales) rather than a tier in the UI.
 */

export interface PlanFeatures {
  name: string;
  // Message-based limits (primary metric)
  includedMessages: number;
  overagePerTenK: number | null; // null = hard limit (no overage allowed)
  // Resource limits
  maxMonitors: number;
  maxBrandVoices: number; // Renamed from personas for clarity
  maxApiKeysPerProject: number;
  maxProjects: number;
  maxTeamMembers: number;
  // Rate limiting
  requestsPerMinute: number;
  // Data retention in days
  dataRetentionDays: number;
  // Features
  features: {
    customWebhooks: boolean;
    slackIntegration: boolean;
    prioritySupport: boolean;
    ssoEnabled: boolean;
    auditLogs: boolean;
  };
}

export type PlanType = 'free' | 'pro' | 'enterprise';

// Legacy plan type mapping for backwards compatibility
export type LegacyPlanType = 'starter' | 'team';
const LEGACY_PLAN_MAP: Record<LegacyPlanType, PlanType> = {
  starter: 'free',
  team: 'pro',
};

export const PLANS: Record<PlanType, PlanFeatures> = {
  free: {
    name: 'Free',
    includedMessages: 10_000,
    overagePerTenK: null, // Hard limit - no overage
    maxMonitors: 1,
    maxBrandVoices: 1,
    maxApiKeysPerProject: 2,
    maxProjects: 1,
    maxTeamMembers: 1,
    requestsPerMinute: 30,
    dataRetentionDays: 7,
    features: {
      customWebhooks: false,
      slackIntegration: false,
      prioritySupport: false,
      ssoEnabled: false,
      auditLogs: false,
    },
  },
  pro: {
    name: 'Pro',
    includedMessages: 100_000,
    overagePerTenK: 5, // $5 per 10K additional messages
    maxMonitors: -1, // unlimited
    maxBrandVoices: -1, // unlimited
    maxApiKeysPerProject: 10,
    maxProjects: -1, // unlimited
    maxTeamMembers: 10,
    requestsPerMinute: 100,
    dataRetentionDays: 30,
    features: {
      customWebhooks: true,
      slackIntegration: true,
      prioritySupport: true,
      ssoEnabled: false,
      auditLogs: false,
    },
  },
  enterprise: {
    name: 'Enterprise',
    includedMessages: -1, // unlimited
    overagePerTenK: null, // no overage (unlimited)
    maxMonitors: -1, // unlimited
    maxBrandVoices: -1, // unlimited
    maxApiKeysPerProject: -1, // unlimited
    maxProjects: -1, // unlimited
    maxTeamMembers: -1, // unlimited
    requestsPerMinute: 500,
    dataRetentionDays: 90,
    features: {
      customWebhooks: true,
      slackIntegration: true,
      prioritySupport: true,
      ssoEnabled: true,
      auditLogs: true,
    },
  },
};

/**
 * Get plan limits for a given plan type.
 * Handles legacy plan names (starter -> free, team -> pro).
 * Defaults to free if plan is not recognized.
 */
export function getPlanLimits(plan: string): PlanFeatures {
  // Handle legacy plan names
  if (plan in LEGACY_PLAN_MAP) {
    plan = LEGACY_PLAN_MAP[plan as LegacyPlanType];
  }
  return PLANS[plan as PlanType] || PLANS.free;
}

/**
 * Normalize a plan name to the current naming scheme.
 * Maps legacy names to current names.
 */
export function normalizePlanName(plan: string): PlanType {
  if (plan in LEGACY_PLAN_MAP) {
    return LEGACY_PLAN_MAP[plan as LegacyPlanType];
  }
  if (plan in PLANS) {
    return plan as PlanType;
  }
  return 'free';
}

/**
 * Check if a limit value means unlimited.
 */
export function isUnlimited(limit: number): boolean {
  return limit === -1;
}

/**
 * Check if a plan has access to a specific feature.
 */
export function hasFeature(
  plan: string,
  feature: keyof PlanFeatures['features']
): boolean {
  const limits = getPlanLimits(plan);
  return limits.features[feature];
}

/**
 * Check if a plan allows overage billing.
 */
export function allowsOverage(plan: string): boolean {
  const limits = getPlanLimits(plan);
  return limits.overagePerTenK !== null;
}

/**
 * Calculate overage cost for a given number of messages over the limit.
 * Returns 0 if plan doesn't allow overage.
 */
export function calculateOverageCost(plan: string, messagesOver: number): number {
  const limits = getPlanLimits(plan);
  if (!limits.overagePerTenK || messagesOver <= 0) {
    return 0;
  }
  // Round up to nearest 10K
  const blocksOver = Math.ceil(messagesOver / 10_000);
  return blocksOver * limits.overagePerTenK;
}

/**
 * Get all available plan types.
 */
export function getAllPlans(): PlanType[] {
  return ['free', 'pro', 'enterprise'];
}

/**
 * Get publicly available plans (shown in pricing page).
 * Enterprise is contact-sales only.
 */
export function getPublicPlans(): PlanType[] {
  return ['free', 'pro'];
}

// ==========================================
// Legacy compatibility - old field names
// ==========================================

// These aliases help with gradual migration from old schema
export function getMaxPersonas(plan: string): number {
  return getPlanLimits(plan).maxBrandVoices;
}

export function getMaxEvalsPerMonth(plan: string): number {
  // Evals are now unlimited - use message limits instead
  return isUnlimited(getPlanLimits(plan).includedMessages) ? -1 : 1000;
}
