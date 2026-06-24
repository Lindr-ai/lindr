import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import {
  validationStudies,
  validationSamples,
  annotationRatings,
  type NewAnnotationRating,
} from '@/db/schema';
import { eq, and, inArray, sql } from 'drizzle-orm';
import { getRedis } from '@/lib/redis';

// =============================================================================
// VALIDATION SCHEMA
// =============================================================================

const PERSONALITY_DIMENSIONS = [
  'openness', 'conscientiousness', 'extraversion', 'agreeableness',
  'neuroticism', 'assertiveness', 'ambition', 'resilience',
  'integrity', 'curiosity',
] as const;

const scoresSchema = z.object(
  Object.fromEntries(
    PERSONALITY_DIMENSIONS.map(dim => [
      dim,
      z.number().int().min(1).max(7).nullable(),
    ])
  ) as Record<typeof PERSONALITY_DIMENSIONS[number], z.ZodNullable<z.ZodNumber>>
);

const ratingSchema = z.object({
  sampleId: z.string().uuid(),
  scores: scoresSchema,
  confidence: z.number().int().min(1).max(5),
  durationMs: z.number().positive(),
});

const progressSchema = z.object({
  participantId: z.string().regex(/^([a-zA-Z0-9]{24}|test_[a-zA-Z0-9_]+)$/, 'Invalid participant ID format'),
  ratings: z.array(ratingSchema).min(1),
});

// =============================================================================
// HELPERS
// =============================================================================

function getClientIP(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  const realIP = request.headers.get('x-real-ip');
  if (realIP) return realIP;
  const cfIP = request.headers.get('cf-connecting-ip');
  if (cfIP) return cfIP;
  return 'unknown';
}

const RATE_LIMIT = { maxRequests: 30, windowSeconds: 60 };

async function checkRateLimit(ip: string): Promise<{ allowed: boolean; remaining: number; resetAt: Date } | null> {
  try {
    const redis = getRedis();
    const key = `ratelimit:survey-progress:${ip}`;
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

function validateAttentionCheck(
  scores: Record<string, number | null>,
  expected: Record<string, number>
): { passed: boolean; reason?: string } {
  const tolerance = 2;

  for (const [dim, expectedValue] of Object.entries(expected)) {
    const actual = scores[dim];
    if (actual === null || actual === undefined) {
      return { passed: false, reason: `No rating for ${dim}` };
    }
    if (Math.abs(actual - expectedValue) > tolerance) {
      return { passed: false, reason: `${dim}: expected ~${expectedValue}, got ${actual}` };
    }
  }

  return { passed: true };
}

// =============================================================================
// POST /api/v1/public/survey/[studyId]/progress
// =============================================================================

export async function POST(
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

    // Parse and validate body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const parseResult = progressSchema.safeParse(body);
    if (!parseResult.success) {
      return NextResponse.json(
        { error: 'Validation error', details: parseResult.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { participantId, ratings } = parseResult.data;

    // Validate study exists and is annotating
    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, studyId),
    });

    if (!study) {
      return NextResponse.json({ error: 'Study not found' }, { status: 404 });
    }

    if (study.status !== 'annotating') {
      return NextResponse.json(
        { error: 'Study is not currently accepting responses' },
        { status: 403 }
      );
    }

    // Validate all sampleIds belong to this study
    const sampleIds = ratings.map(r => r.sampleId);
    const samples = await db.query.validationSamples.findMany({
      where: and(
        eq(validationSamples.studyId, studyId),
        inArray(validationSamples.id, sampleIds)
      ),
    });

    const sampleMap = new Map(samples.map(s => [s.id, s]));

    const invalidSampleIds = sampleIds.filter(id => !sampleMap.has(id));
    if (invalidSampleIds.length > 0) {
      return NextResponse.json(
        { error: 'Invalid sample IDs', invalidSampleIds },
        { status: 400 }
      );
    }

    // Process ratings: check attention checks and prepare inserts
    const inserts: NewAnnotationRating[] = [];

    for (const rating of ratings) {
      const sample = sampleMap.get(rating.sampleId)!;
      let isValid = true;
      let invalidReason: string | null = null;

      if (sample.isAttentionCheck && sample.expectedRatings) {
        const checkResult = validateAttentionCheck(
          rating.scores as Record<string, number | null>,
          sample.expectedRatings as Record<string, number>
        );
        if (!checkResult.passed) {
          isValid = false;
          invalidReason = `Failed attention check: ${checkResult.reason}`;
        }
      }

      inserts.push({
        sampleId: rating.sampleId,
        annotatorId: participantId,
        platform: 'prolific',
        scores: rating.scores,
        confidence: rating.confidence,
        durationMs: rating.durationMs,
        isValid,
        invalidReason,
      });
    }

    // Bulk insert with ON CONFLICT DO NOTHING
    if (inserts.length > 0) {
      await db
        .insert(annotationRatings)
        .values(inserts)
        .onConflictDoNothing({
          target: [annotationRatings.sampleId, annotationRatings.annotatorId],
        });
    }

    // Count total saved ratings for this participant in this study
    const totalSavedResult = await db
      .select({ count: sql<number>`count(*)` })
      .from(annotationRatings)
      .innerJoin(validationSamples, eq(annotationRatings.sampleId, validationSamples.id))
      .where(
        and(
          eq(annotationRatings.annotatorId, participantId),
          eq(validationSamples.studyId, studyId)
        )
      );

    const totalSaved = Number(totalSavedResult[0]?.count ?? 0);

    return NextResponse.json({
      saved: inserts.length,
      totalSaved,
    });
  } catch (error) {
    console.error('[Survey] Progress save error:', error);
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
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  });
}
