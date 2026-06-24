import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import {
  validationStudies,
  validationSamples,
  annotationRatings,
} from '@/db/schema';
import { eq, and, asc, lt } from 'drizzle-orm';
import { getRedis } from '@/lib/redis';

// =============================================================================
// HELPERS
// =============================================================================

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

function seededRandom(seed: number): () => number {
  return function() {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function fisherYatesShuffle<T>(arr: T[], rng: () => number): T[] {
  const shuffled = [...arr];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function getClientIP(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIP = request.headers.get('x-real-ip');
  if (realIP) return realIP;
  const cfIP = request.headers.get('cf-connecting-ip');
  if (cfIP) return cfIP;
  return 'unknown';
}

const RATE_LIMIT = { maxRequests: 10, windowSeconds: 60 };

async function checkRateLimit(ip: string): Promise<{ allowed: boolean; remaining: number; resetAt: Date } | null> {
  try {
    const redis = getRedis();
    const key = `ratelimit:survey-assign:${ip}`;
    const now = Date.now();
    const windowMs = RATE_LIMIT.windowSeconds * 1000;
    const windowStart = now - windowMs;

    const pipeline = redis.pipeline();
    pipeline.zremrangebyscore(key, 0, windowStart);
    const requestId = `${now}-${Math.random().toString(36).substring(7)}`;
    pipeline.zadd(key, now, requestId);
    pipeline.zcard(key);
    pipeline.pexpire(key, windowMs);

    const results = await pipeline.exec();
    const count = (results?.[2]?.[1] as number) || 0;
    const remaining = Math.max(0, RATE_LIMIT.maxRequests - count);
    const resetAt = new Date(now + windowMs);

    return { allowed: count <= RATE_LIMIT.maxRequests, remaining, resetAt };
  } catch (error) {
    console.error('[Survey] Rate limit check failed:', error);
    return null;
  }
}

// =============================================================================
// GET /api/v1/public/survey/[studyId]/assign
// =============================================================================

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ studyId: string }> }
) {
  try {
    const { studyId } = await params;

    // Rate limit
    const clientIP = getClientIP(request);
    const rateLimitResult = await checkRateLimit(clientIP);
    if (rateLimitResult && !rateLimitResult.allowed) {
      const retryAfter = Math.ceil((rateLimitResult.resetAt.getTime() - Date.now()) / 1000);
      return NextResponse.json(
        { error: 'Rate limit exceeded', retryAfter },
        { status: 429, headers: { 'Retry-After': retryAfter.toString() } }
      );
    }

    // Get PID from query params
    const pid = request.nextUrl.searchParams.get('pid');
    if (!pid) {
      return NextResponse.json({ error: 'Missing pid query parameter' }, { status: 400 });
    }

    // Validate PID format: 24 alphanumeric (Prolific) or test_ prefix for testing
    if (!/^([a-zA-Z0-9]{24}|test_[a-zA-Z0-9_]+)$/.test(pid)) {
      return NextResponse.json({ error: 'Invalid participant ID format' }, { status: 400 });
    }

    // Validate study exists and is in annotating status
    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, studyId),
    });

    if (!study) {
      return NextResponse.json({ error: 'Study not found' }, { status: 404 });
    }

    if (study.status !== 'annotating') {
      return NextResponse.json(
        { error: 'Study is not currently accepting responses', status: study.status },
        { status: 403 }
      );
    }

    // Check if participant already has ratings for this study's samples
    const existingRatings = await db
      .select({ sampleId: annotationRatings.sampleId })
      .from(annotationRatings)
      .innerJoin(validationSamples, eq(annotationRatings.sampleId, validationSamples.id))
      .where(
        and(
          eq(annotationRatings.annotatorId, pid),
          eq(validationSamples.studyId, studyId)
        )
      );

    const ratedSampleIds = new Set(existingRatings.map(r => r.sampleId));

    if (ratedSampleIds.size >= 30) {
      return NextResponse.json(
        { error: 'already_completed' },
        { status: 409 }
      );
    }

    // If partial ratings exist, find remaining samples to reach 30
    if (ratedSampleIds.size > 0) {
      // Get all samples assigned to this PID that haven't been rated yet
      // We need to return the remaining unrated samples
      const allStudySamples = await db.query.validationSamples.findMany({
        where: eq(validationSamples.studyId, studyId),
        columns: { id: true, textContent: true, isAttentionCheck: true },
      });

      const unratedSamples = allStudySamples
        .filter(s => !ratedSampleIds.has(s.id))
        .map((s, idx) => ({
          sampleId: s.id,
          textContent: s.textContent,
          order: idx,
        }));

      const remaining = 30 - ratedSampleIds.size;
      const samplesToReturn = unratedSamples.slice(0, remaining);

      return NextResponse.json({
        participantId: pid,
        studyId,
        samples: samplesToReturn,
        totalSamples: 30,
        completedSamples: ratedSampleIds.size,
      });
    }

    // Fresh assignment: get 27 real samples + 3 attention checks

    // Get real sample candidates: annotation_count < 3, not attention checks
    const realCandidates = await db.query.validationSamples.findMany({
      where: and(
        eq(validationSamples.studyId, studyId),
        eq(validationSamples.isAttentionCheck, false),
        lt(validationSamples.annotationCount, 3)
      ),
      orderBy: [asc(validationSamples.annotationCount), asc(validationSamples.createdAt)],
      columns: { id: true, textContent: true },
    });

    if (realCandidates.length < 27) {
      return NextResponse.json(
        { error: 'Not enough samples available for assignment' },
        { status: 503 }
      );
    }

    // Use hash of PID as offset into sorted list
    const offset = hashString(pid) % realCandidates.length;
    const realSamples: typeof realCandidates = [];
    for (let i = 0; i < 27 && realSamples.length < 27; i++) {
      const idx = (offset + i) % realCandidates.length;
      realSamples.push(realCandidates[idx]);
    }

    // Get attention check samples
    const attentionChecks = await db.query.validationSamples.findMany({
      where: and(
        eq(validationSamples.studyId, studyId),
        eq(validationSamples.isAttentionCheck, true)
      ),
      columns: { id: true, textContent: true },
    });

    if (attentionChecks.length < 3) {
      return NextResponse.json(
        { error: 'Not enough attention check samples available' },
        { status: 503 }
      );
    }

    // Select 3 attention checks using seeded PRNG
    const rng = seededRandom(hashString(pid));
    const shuffledChecks = fisherYatesShuffle(attentionChecks, rng);
    const selectedChecks = shuffledChecks.slice(0, 3);

    // Combine all 30 samples and shuffle with Fisher-Yates seeded by PID
    const allSamples = [...realSamples, ...selectedChecks];
    const rngShuffle = seededRandom(hashString(pid) + 1); // Different seed for shuffle
    const shuffled = fisherYatesShuffle(allSamples, rngShuffle);

    // Return samples WITHOUT exposing isAttentionCheck or expectedRatings
    const samples = shuffled.map((s, idx) => ({
      sampleId: s.id,
      textContent: s.textContent,
      order: idx,
    }));

    return NextResponse.json({
      participantId: pid,
      studyId,
      samples,
      totalSamples: 30,
    });
  } catch (error) {
    console.error('[Survey] Assign error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  });
}
