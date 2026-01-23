/**
 * Usage tracking service.
 *
 * Records and aggregates usage metrics per organization per day.
 */

import { db } from '@/db';
import { usageRecords } from '@/db/schema';
import { eq, and, sql } from 'drizzle-orm';

export type UsageType = 'apiCalls' | 'evalRuns' | 'gatewayRequests';

/**
 * Get today's date string in YYYY-MM-DD format.
 */
function getTodayDate(): string {
  return new Date().toISOString().split('T')[0];
}

/**
 * Increment a usage counter for an organization.
 *
 * Uses a find-or-create pattern with atomic update.
 *
 * @param orgId - Internal organization UUID
 * @param type - The type of usage to increment
 * @param amount - Amount to increment (default: 1)
 */
export async function incrementUsage(
  orgId: string,
  type: UsageType,
  amount: number = 1
): Promise<void> {
  const today = getTodayDate();

  try {
    // Find existing record for today
    const existing = await db.query.usageRecords.findFirst({
      where: and(
        eq(usageRecords.orgId, orgId),
        eq(usageRecords.date, today)
      ),
    });

    if (existing) {
      // Update existing record with atomic increment
      const columnName = toSnakeCase(type);
      await db.execute(sql`
        UPDATE usage_records
        SET ${sql.identifier(columnName)} = COALESCE(${sql.identifier(columnName)}, 0) + ${amount}
        WHERE id = ${existing.id}
      `);
    } else {
      // Create new record
      const insertData: Record<string, unknown> = {
        orgId,
        date: today,
        apiCalls: 0,
        evalRuns: 0,
        gatewayRequests: 0,
      };
      insertData[type] = amount;

      await db.insert(usageRecords).values(insertData as typeof usageRecords.$inferInsert);
    }
  } catch (error) {
    // Log but don't throw - usage tracking should not break requests
    console.error('[Usage] Failed to increment usage:', error);
  }
}

/**
 * Increment API calls usage.
 */
export async function recordApiCall(orgId: string, count: number = 1): Promise<void> {
  return incrementUsage(orgId, 'apiCalls', count);
}

/**
 * Increment eval runs usage.
 */
export async function recordEvalRun(orgId: string, count: number = 1): Promise<void> {
  return incrementUsage(orgId, 'evalRuns', count);
}

/**
 * Increment gateway requests usage.
 */
export async function recordGatewayRequest(orgId: string, count: number = 1): Promise<void> {
  return incrementUsage(orgId, 'gatewayRequests', count);
}

/**
 * Get usage for an organization for a date range.
 */
export async function getUsageForPeriod(
  orgId: string,
  startDate: string,
  endDate?: string
): Promise<{
  apiCalls: number;
  evalRuns: number;
  gatewayRequests: number;
}> {
  const result = await db
    .select({
      apiCalls: sql<number>`COALESCE(SUM(api_calls), 0)::int`,
      evalRuns: sql<number>`COALESCE(SUM(eval_runs), 0)::int`,
      gatewayRequests: sql<number>`COALESCE(SUM(gateway_requests), 0)::int`,
    })
    .from(usageRecords)
    .where(
      and(
        eq(usageRecords.orgId, orgId),
        sql`date >= ${startDate}`,
        endDate ? sql`date <= ${endDate}` : sql`1=1`
      )
    );

  return {
    apiCalls: result[0]?.apiCalls ?? 0,
    evalRuns: result[0]?.evalRuns ?? 0,
    gatewayRequests: result[0]?.gatewayRequests ?? 0,
  };
}

/**
 * Get today's usage for an organization.
 */
export async function getTodayUsage(orgId: string): Promise<{
  apiCalls: number;
  evalRuns: number;
  gatewayRequests: number;
}> {
  return getUsageForPeriod(orgId, getTodayDate());
}

/**
 * Convert camelCase to snake_case.
 */
function toSnakeCase(str: string): string {
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}
