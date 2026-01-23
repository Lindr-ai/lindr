/**
 * Audit logging service.
 *
 * Tracks important actions for security, compliance, and debugging.
 */

import { NextRequest } from 'next/server';
import { db } from '@/db';
import { auditLogs, NewAuditLog } from '@/db/schema';

// Action types for type safety
export type AuditAction =
  // Auth actions
  | 'auth.login'
  | 'auth.logout'
  | 'auth.api_key_used'
  // Persona actions
  | 'persona.create'
  | 'persona.update'
  | 'persona.delete'
  // Eval actions
  | 'eval.create'
  | 'eval.run'
  | 'eval.complete'
  | 'eval.delete'
  // Dataset actions
  | 'dataset.create'
  | 'dataset.update'
  | 'dataset.delete'
  // Project actions
  | 'project.create'
  | 'project.update'
  | 'project.delete'
  // API Key actions
  | 'api_key.create'
  | 'api_key.revoke'
  // Billing actions
  | 'billing.subscribe'
  | 'billing.cancel'
  | 'billing.change_plan'
  | 'billing.payment_success'
  | 'billing.payment_failed'
  // Rate limit actions
  | 'rate_limit.exceeded'
  | 'plan_limit.exceeded';

export type AuditResource =
  | 'auth'
  | 'personas'
  | 'evals'
  | 'datasets'
  | 'projects'
  | 'api_keys'
  | 'billing'
  | 'rate_limit';

export interface AuditLogEntry {
  orgId: string;
  userId?: string;
  apiKeyId?: string;
  action: AuditAction;
  resource: AuditResource;
  resourceId?: string;
  method?: string;
  path?: string;
  ipAddress?: string;
  userAgent?: string;
  changes?: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
  };
  status?: 'success' | 'failure';
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Log an audit event.
 *
 * This function is fire-and-forget to avoid blocking the main request.
 */
export function logAudit(entry: AuditLogEntry): void {
  // Fire and forget - don't await
  writeAuditLog(entry).catch((error) => {
    console.error('[Audit] Failed to write audit log:', error);
  });
}

/**
 * Log an audit event and wait for completion.
 *
 * Use this when you need to ensure the log is written before proceeding.
 */
export async function logAuditAsync(entry: AuditLogEntry): Promise<void> {
  await writeAuditLog(entry);
}

/**
 * Internal function to write audit log to database.
 */
async function writeAuditLog(entry: AuditLogEntry): Promise<void> {
  try {
    const record: NewAuditLog = {
      orgId: entry.orgId,
      userId: entry.userId,
      apiKeyId: entry.apiKeyId,
      action: entry.action,
      resource: entry.resource,
      resourceId: entry.resourceId,
      method: entry.method,
      path: entry.path,
      ipAddress: entry.ipAddress,
      userAgent: entry.userAgent,
      changes: entry.changes,
      status: entry.status || 'success',
      errorMessage: entry.errorMessage,
      metadata: entry.metadata,
    };

    await db.insert(auditLogs).values(record);
  } catch (error) {
    // Log to console but don't throw - audit failures shouldn't break requests
    console.error('[Audit] Database write failed:', error);
  }
}

/**
 * Extract request context from a Next.js request.
 */
export function getRequestContext(request: NextRequest): {
  method: string;
  path: string;
  ipAddress: string | undefined;
  userAgent: string | undefined;
} {
  return {
    method: request.method,
    path: new URL(request.url).pathname,
    ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
               request.headers.get('x-real-ip') ||
               undefined,
    userAgent: request.headers.get('user-agent') || undefined,
  };
}

/**
 * Helper to log a successful resource creation.
 */
export function logResourceCreated(
  request: NextRequest,
  orgId: string,
  userId: string,
  resource: AuditResource,
  resourceId: string,
  resourceData: Record<string, unknown>
): void {
  const ctx = getRequestContext(request);
  logAudit({
    orgId,
    userId,
    action: `${resource.replace('s', '')}.create` as AuditAction,
    resource,
    resourceId,
    ...ctx,
    changes: { after: resourceData },
  });
}

/**
 * Helper to log a successful resource update.
 */
export function logResourceUpdated(
  request: NextRequest,
  orgId: string,
  userId: string,
  resource: AuditResource,
  resourceId: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>
): void {
  const ctx = getRequestContext(request);
  logAudit({
    orgId,
    userId,
    action: `${resource.replace('s', '')}.update` as AuditAction,
    resource,
    resourceId,
    ...ctx,
    changes: { before, after },
  });
}

/**
 * Helper to log a successful resource deletion.
 */
export function logResourceDeleted(
  request: NextRequest,
  orgId: string,
  userId: string,
  resource: AuditResource,
  resourceId: string,
  resourceData?: Record<string, unknown>
): void {
  const ctx = getRequestContext(request);
  logAudit({
    orgId,
    userId,
    action: `${resource.replace('s', '')}.delete` as AuditAction,
    resource,
    resourceId,
    ...ctx,
    changes: resourceData ? { before: resourceData } : undefined,
  });
}

/**
 * Helper to log a rate limit exceeded event.
 */
export function logRateLimitExceeded(
  request: NextRequest,
  orgId: string,
  userId: string | undefined,
  plan: string,
  limit: number,
  remaining: number
): void {
  const ctx = getRequestContext(request);
  logAudit({
    orgId,
    userId,
    action: 'rate_limit.exceeded',
    resource: 'rate_limit',
    ...ctx,
    status: 'failure',
    metadata: { plan, limit, remaining },
  });
}

/**
 * Helper to log a plan limit exceeded event.
 */
export function logPlanLimitExceeded(
  request: NextRequest,
  orgId: string,
  userId: string,
  resource: AuditResource,
  limitType: string,
  current: number,
  limit: number
): void {
  const ctx = getRequestContext(request);
  logAudit({
    orgId,
    userId,
    action: 'plan_limit.exceeded',
    resource,
    ...ctx,
    status: 'failure',
    metadata: { limitType, current, limit },
  });
}

/**
 * Helper to log billing events.
 */
export function logBillingEvent(
  orgId: string,
  userId: string | undefined,
  action: Extract<AuditAction, `billing.${string}`>,
  metadata: Record<string, unknown>
): void {
  logAudit({
    orgId,
    userId,
    action,
    resource: 'billing',
    metadata,
  });
}

/**
 * Helper to log API key usage.
 */
export function logApiKeyUsed(
  request: NextRequest,
  orgId: string,
  apiKeyId: string,
  apiKeyName: string
): void {
  const ctx = getRequestContext(request);
  logAudit({
    orgId,
    apiKeyId,
    action: 'auth.api_key_used',
    resource: 'auth',
    ...ctx,
    metadata: { apiKeyName },
  });
}
