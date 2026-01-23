/**
 * Prometheus metrics endpoint for observability.
 * Exposes application metrics in Prometheus text format.
 *
 * GET /api/v1/internal/metrics
 */

import { NextRequest, NextResponse } from 'next/server';
import { getMetrics, getMetricsContentType } from '@/lib/metrics';
import { getResilienceStatus, getLockInfo } from '@/lib/resilience';

/**
 * Internal API key for metrics endpoint authentication.
 * In production, you may want to allow Prometheus to scrape without auth
 * if it's behind a firewall, or use a separate metrics key.
 */
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;
const METRICS_API_KEY = process.env.METRICS_API_KEY || INTERNAL_API_KEY;

export async function GET(request: NextRequest) {
  // Check for API key auth (optional - can be disabled for internal scraping)
  const authHeader = request.headers.get('authorization');
  const providedKey = authHeader?.replace('Bearer ', '');

  // If metrics key is configured, require authentication
  if (METRICS_API_KEY && providedKey !== METRICS_API_KEY) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 }
    );
  }

  try {
    // Check if JSON format is requested
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format');

    if (format === 'json') {
      // Return JSON format for debugging
      const circuitBreakers = getResilienceStatus();

      // Get lock status for cron jobs
      const [deliverAlertsLock, analyzeSessionsLock, aggregateLock] = await Promise.all([
        getLockInfo('cron:deliver-alerts'),
        getLockInfo('cron:analyze-sessions'),
        getLockInfo('cron:aggregate-all:' + new Date().toISOString().split('T')[0]),
      ]);

      return NextResponse.json({
        circuitBreakers,
        locks: {
          deliverAlerts: deliverAlertsLock,
          analyzeSessions: analyzeSessionsLock,
          aggregate: aggregateLock,
        },
        timestamp: new Date().toISOString(),
      });
    }

    // Return Prometheus text format
    const metrics = await getMetrics();

    return new NextResponse(metrics, {
      headers: {
        'Content-Type': getMetricsContentType(),
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
    });
  } catch (error) {
    console.error('Error generating metrics:', error);
    return NextResponse.json(
      { error: 'Failed to generate metrics' },
      { status: 500 }
    );
  }
}
