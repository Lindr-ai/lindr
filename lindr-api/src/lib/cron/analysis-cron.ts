/**
 * Background cron job for processing personality analysis.
 * Runs every minute to process pending sessions.
 */

import cron from 'node-cron';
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
import { consumeFromAnalysisQueue, claimStaleMessages } from '@/lib/queue';

const BATCH_SIZE = 50;
let isRunning = false;

/**
 * Process pending sessions for personality analysis.
 */
async function processAnalysisQueue() {
  // Prevent concurrent runs
  if (isRunning) {
    console.log('[Cron] Analysis job already running, skipping');
    return;
  }

  isRunning = true;
  const startTime = Date.now();

  try {
    // First, try to claim any stale messages from crashed runs
    const staleSessionIds = await claimStaleMessages(300000, 10);

    // Then consume new messages from the Redis stream
    const queuedSessionIds = await consumeFromAnalysisQueue(BATCH_SIZE);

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
        limit: BATCH_SIZE,
        orderBy: (sessions, { asc }) => [asc(sessions.createdAt)],
      });
    }

    if (pendingSessions.length === 0) {
      return;
    }

    console.log(`[Cron] Processing ${pendingSessions.length} sessions`);

    let successCount = 0;
    let errorCount = 0;

    for (const session of pendingSessions) {
      try {
        await processSession(session);
        successCount++;
      } catch (error) {
        console.error(`[Cron] Error processing session ${session.id}:`, error);
        errorCount++;
      }
    }

    const duration = Date.now() - startTime;
    console.log(`[Cron] Completed: ${successCount} success, ${errorCount} errors in ${duration}ms`);
  } catch (error) {
    console.error('[Cron] Analysis job error:', error);
  } finally {
    isRunning = false;
  }
}

/**
 * Process a single session: analyze, calculate drift, create alerts if needed.
 */
async function processSession(session: typeof sessions.$inferSelect): Promise<void> {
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

    return;
  }

  // Analyze personality from response text
  const scores = await analyzePersonality(responseText);

  // If session has an associated persona, calculate drift
  let driftScore: number | null = null;
  let driftDetails: Record<string, number> | null = null;
  let flagged = false;
  let flagReason: string | null = null;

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
        await checkAndCreateAlerts(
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
}

/**
 * Start the analysis cron job.
 * Runs every minute.
 */
export function startAnalysisCron() {
  console.log('[Cron] Starting analysis cron job (every minute)');

  // Run every minute
  cron.schedule('* * * * *', () => {
    processAnalysisQueue();
  });

  // Also run immediately on startup to process any backlog
  setTimeout(() => {
    console.log('[Cron] Running initial analysis check');
    processAnalysisQueue();
  }, 5000); // Wait 5 seconds for DB connections to be ready
}
