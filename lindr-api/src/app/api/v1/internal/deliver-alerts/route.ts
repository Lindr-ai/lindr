/**
 * Internal endpoint to process and deliver pending alerts.
 * Called by cron job or queue worker.
 * Uses distributed locking to prevent duplicate execution in multi-instance deployments.
 *
 * POST /api/v1/internal/deliver-alerts
 */

import { NextRequest, NextResponse } from 'next/server';
import { processPendingAlerts, type DeliveryResult } from '@/lib/alerts/delivery';
import { withLock } from '@/lib/resilience';

/**
 * Internal API key for cron/worker authentication.
 */
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;

/**
 * Default time window to look for undelivered alerts (in minutes).
 */
const DEFAULT_MINUTES_BACK = 5;

interface DeliverAlertsRequest {
  minutesBack?: number;
}

export async function POST(request: NextRequest) {
  try {
    // Authenticate internal request
    const authHeader = request.headers.get('authorization');
    const providedKey = authHeader?.replace('Bearer ', '');

    if (!INTERNAL_API_KEY || providedKey !== INTERNAL_API_KEY) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Parse optional parameters from body
    let minutesBack = DEFAULT_MINUTES_BACK;
    try {
      const body: DeliverAlertsRequest = await request.json();
      if (body.minutesBack && typeof body.minutesBack === 'number') {
        minutesBack = Math.min(Math.max(body.minutesBack, 1), 60); // 1-60 minutes
      }
    } catch {
      // No body or invalid JSON, use defaults
    }

    // Use distributed lock to prevent duplicate execution
    const lockResult = await withLock(
      'cron:deliver-alerts',
      async () => {
        // Process pending alerts
        const results = await processPendingAlerts(minutesBack);

        // Aggregate statistics
        const totalProcessed = results.length;
        const successCount = results.filter((r) => r.success).length;
        const failedCount = results.filter((r) => !r.success).length;

        const channelStats = {
          email: { sent: 0, failed: 0 },
          slack: { sent: 0, failed: 0 },
          webhook: { sent: 0, failed: 0 },
        };

        for (const result of results) {
          for (const channel of result.channels) {
            if (channel.success) {
              channelStats[channel.channel].sent++;
            } else {
              channelStats[channel.channel].failed++;
            }
          }
        }

        return {
          totalProcessed,
          successCount,
          failedCount,
          channelStats,
          results,
        };
      },
      { ttlMs: 300000 } // 5 minute lock TTL
    );

    // Check if job was skipped due to lock
    if (lockResult.skipped) {
      return NextResponse.json({
        message: 'Job already running on another instance',
        skipped: true,
      });
    }

    // Check for errors
    if (lockResult.error) {
      console.error('Error in deliver-alerts job:', lockResult.error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }

    const { totalProcessed, successCount, failedCount, channelStats, results } = lockResult.result!;

    return NextResponse.json({
      message: `Processed ${totalProcessed} alerts`,
      processed: totalProcessed,
      success: successCount,
      failed: failedCount,
      channels: channelStats,
      results,
    });
  } catch (error) {
    console.error('Error in deliver-alerts endpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * GET endpoint to check delivery status (for monitoring).
 */
export async function GET(request: NextRequest) {
  try {
    // Authenticate internal request
    const authHeader = request.headers.get('authorization');
    const providedKey = authHeader?.replace('Bearer ', '');

    if (!INTERNAL_API_KEY || providedKey !== INTERNAL_API_KEY) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Count pending alerts (import needed for db query)
    const { db } = await import('@/db');
    const { alerts } = await import('@/db/schema');
    const { isNull, gte, and } = await import('drizzle-orm');

    const cutoffTime = new Date(Date.now() - DEFAULT_MINUTES_BACK * 60 * 1000);

    const pendingAlerts = await db.query.alerts.findMany({
      where: and(
        isNull(alerts.deliveredAt),
        gte(alerts.createdAt, cutoffTime)
      ),
      columns: { id: true },
    });

    return NextResponse.json({
      pendingCount: pendingAlerts.length,
      windowMinutes: DEFAULT_MINUTES_BACK,
    });
  } catch (error) {
    console.error('Error checking pending delivery count:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
