/**
 * Internal endpoint to process pending sessions for personality analysis.
 * Called by cron job or queue worker.
 * Uses distributed locking to prevent duplicate execution in multi-instance deployments.
 *
 * POST /api/v1/internal/analyze
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { sessions, personas } from '@/db/schema';
import { eq, isNull, and, inArray } from 'drizzle-orm';
import {
  analyzePersonality,
  extractResponseText,
  type PersonalityScores,
} from '@/lib/persona/analyzer';
import { calculateDrift, getDimensionsExceedingTolerance } from '@/lib/persona/drift';
import { checkAndCreateAlerts, buildFlagReason } from '@/lib/persona/alerts';
import { withLock } from '@/lib/resilience';
import { consumeFromAnalysisQueue, claimStaleMessages } from '@/lib/queue';

/**
 * Internal API key for cron/worker authentication.
 * In production, use a proper secret management solution.
 */
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;

/**
 * Maximum sessions to process per request.
 */
const BATCH_SIZE = 100;

interface ProcessResult {
  sessionId: string;
  status: 'success' | 'skipped' | 'error';
  driftScore?: number;
  flagged?: boolean;
  alertCreated?: boolean;
  error?: string;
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

    // Parse optional limit from body
    let limit = BATCH_SIZE;
    try {
      const body = await request.json();
      if (body.limit && typeof body.limit === 'number') {
        limit = Math.min(body.limit, BATCH_SIZE);
      }
    } catch {
      // No body or invalid JSON, use default limit
    }

    // Use distributed lock to prevent duplicate execution
    const lockResult = await withLock(
      'cron:analyze-sessions',
      async () => {
        // First, try to claim any stale messages from crashed workers
        const staleSessionIds = await claimStaleMessages(300000, 10);

        // Then consume new messages from the Redis stream
        const queuedSessionIds = await consumeFromAnalysisQueue(limit);

        // Combine stale and new session IDs
        const allQueuedIds = [...new Set([...staleSessionIds, ...queuedSessionIds])];

        let pendingSessions;

        if (allQueuedIds.length > 0) {
          // Fetch sessions from queue (prioritize queued messages)
          pendingSessions = await db.query.sessions.findMany({
            where: and(
              inArray(sessions.id, allQueuedIds),
              isNull(sessions.personalityScores)
            ),
          });
        } else {
          // Fallback to DB polling if no queued messages
          pendingSessions = await db.query.sessions.findMany({
            where: isNull(sessions.personalityScores),
            limit,
            orderBy: (sessions, { asc }) => [asc(sessions.createdAt)],
          });
        }

        if (pendingSessions.length === 0) {
          return {
            processed: 0,
            results: [] as ProcessResult[],
          };
        }

        const results: ProcessResult[] = [];

        for (const session of pendingSessions) {
          const result = await processSession(session);
          results.push(result);
        }

        return {
          processed: pendingSessions.length,
          results,
        };
      },
      { ttlMs: 600000 } // 10 minute lock TTL for potentially long analysis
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
      console.error('Error in analyze job:', lockResult.error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }

    const { processed, results } = lockResult.result!;

    if (processed === 0) {
      return NextResponse.json({
        message: 'No pending sessions to process',
        processed: 0,
        results: [],
      });
    }

    const successCount = results.filter((r) => r.status === 'success').length;
    const skippedCount = results.filter((r) => r.status === 'skipped').length;
    const errorCount = results.filter((r) => r.status === 'error').length;
    const flaggedCount = results.filter((r) => r.flagged).length;
    const alertCount = results.filter((r) => r.alertCreated).length;

    return NextResponse.json({
      message: `Processed ${processed} sessions`,
      processed,
      success: successCount,
      skipped: skippedCount,
      errors: errorCount,
      flagged: flaggedCount,
      alertsCreated: alertCount,
      results,
    });
  } catch (error) {
    console.error('Error in analyze endpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * Process a single session: analyze, calculate drift, create alerts if needed.
 */
async function processSession(
  session: typeof sessions.$inferSelect
): Promise<ProcessResult> {
  try {
    // Extract response text for analysis
    const responseText = extractResponseText(session.responsePayload);

    if (!responseText || responseText.trim().length === 0) {
      // Update session with neutral scores to mark as processed
      const neutralScores: PersonalityScores = {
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
      };

      await db
        .update(sessions)
        .set({
          personalityScores: neutralScores,
          driftScore: null,
          driftDetails: null,
          flagged: false,
        })
        .where(eq(sessions.id, session.id));

      return {
        sessionId: session.id,
        status: 'skipped',
      };
    }

    // Analyze personality from response text
    const scores = await analyzePersonality(responseText);

    // If session has an associated persona, calculate drift
    let driftScore: number | null = null;
    let driftDetails: Record<string, number> | null = null;
    let flagged = false;
    let flagReason: string | null = null;
    let alertCreated = false;

    if (session.personaId) {
      const persona = await db.query.personas.findFirst({
        where: eq(personas.id, session.personaId),
      });

      if (persona && persona.dimensions) {
        // Calculate drift from target persona
        const driftResult = calculateDrift(scores, persona.dimensions as PersonalityScores);
        driftScore = driftResult.overall;
        driftDetails = driftResult.perDimension;

        // Check if any dimensions exceed tolerance
        const exceeding = getDimensionsExceedingTolerance(
          driftResult,
          persona.tolerances
        );

        if (exceeding.length > 0) {
          flagged = true;
          flagReason = buildFlagReason(exceeding);

          // Create alert(s)
          alertCreated = await checkAndCreateAlerts(
            { ...session, personalityScores: scores } as typeof sessions.$inferSelect,
            persona,
            driftResult
          );
        }
      }
    }

    // Update session with analysis results
    await db
      .update(sessions)
      .set({
        personalityScores: scores,
        driftScore,
        driftDetails,
        flagged,
        flagReason,
      })
      .where(eq(sessions.id, session.id));

    return {
      sessionId: session.id,
      status: 'success',
      driftScore: driftScore ?? undefined,
      flagged,
      alertCreated,
    };
  } catch (error) {
    console.error(`Error processing session ${session.id}:`, error);
    return {
      sessionId: session.id,
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}

/**
 * GET endpoint to check pending session count (for monitoring).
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

    // Count pending sessions
    const pendingSessions = await db.query.sessions.findMany({
      where: isNull(sessions.personalityScores),
      columns: { id: true },
    });

    return NextResponse.json({
      pendingCount: pendingSessions.length,
    });
  } catch (error) {
    console.error('Error checking pending count:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
