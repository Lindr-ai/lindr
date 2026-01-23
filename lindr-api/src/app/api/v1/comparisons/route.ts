import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { evalComparisons, evalRuns, personas } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { z } from 'zod';
import { calculateComparison } from '@/lib/evals/comparison';
import type { PersonalityScores } from '@/lib/persona/analyzer';

const createComparisonSchema = z.object({
  name: z.string().max(100).optional(),
  baselineEvalId: z.string().uuid(),
  candidateEvalId: z.string().uuid(),
  projectId: z.string().uuid().optional(),
});

// GET /api/v1/comparisons - List all comparisons for the organization
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const projectId = searchParams.get('projectId');

    const filters = [eq(evalComparisons.orgId, orgId)];
    if (projectId) {
      filters.push(eq(evalComparisons.projectId, projectId));
    }

    const comparisons = await db.query.evalComparisons.findMany({
      where: and(...filters),
      orderBy: (evalComparisons, { desc }) => [desc(evalComparisons.createdAt)],
    });

    const response = NextResponse.json({ comparisons });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching comparisons:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST /api/v1/comparisons - Create a new comparison between two eval runs
export async function POST(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const body = await request.json();
    const validated = createComparisonSchema.parse(body);

    // Fetch baseline eval run
    const baselineRun = await db.query.evalRuns.findFirst({
      where: and(
        eq(evalRuns.id, validated.baselineEvalId),
        eq(evalRuns.orgId, orgId)
      ),
    });

    if (!baselineRun) {
      return NextResponse.json(
        { error: 'Baseline eval run not found' },
        { status: 404 }
      );
    }

    if (baselineRun.status !== 'completed' || !baselineRun.avgScores) {
      return NextResponse.json(
        { error: 'Baseline eval run is not completed or has no scores' },
        { status: 400 }
      );
    }

    // Fetch candidate eval run
    const candidateRun = await db.query.evalRuns.findFirst({
      where: and(
        eq(evalRuns.id, validated.candidateEvalId),
        eq(evalRuns.orgId, orgId)
      ),
    });

    if (!candidateRun) {
      return NextResponse.json(
        { error: 'Candidate eval run not found' },
        { status: 404 }
      );
    }

    if (candidateRun.status !== 'completed' || !candidateRun.avgScores) {
      return NextResponse.json(
        { error: 'Candidate eval run is not completed or has no scores' },
        { status: 400 }
      );
    }

    // Both runs should reference the same persona for meaningful comparison
    if (baselineRun.personaId !== candidateRun.personaId) {
      return NextResponse.json(
        { error: 'Baseline and candidate must use the same persona' },
        { status: 400 }
      );
    }

    // Get the target persona dimensions
    const persona = await db.query.personas.findFirst({
      where: eq(personas.id, baselineRun.personaId),
    });

    if (!persona) {
      return NextResponse.json(
        { error: 'Persona not found' },
        { status: 404 }
      );
    }

    // Calculate comparison
    const comparisonResult = calculateComparison(
      baselineRun.avgScores as PersonalityScores,
      candidateRun.avgScores as PersonalityScores,
      { targetDimensions: persona.dimensions }
    );

    // Generate name if not provided
    const comparisonName = validated.name ||
      `${baselineRun.name} vs ${candidateRun.name}`;

    // Store comparison
    const [newComparison] = await db
      .insert(evalComparisons)
      .values({
        orgId: orgId,
        projectId: validated.projectId,
        name: comparisonName,
        baselineEvalId: validated.baselineEvalId,
        candidateEvalId: validated.candidateEvalId,
        diff: comparisonResult.diff,
        overallImprovement: comparisonResult.overallImprovement,
        recommendation: comparisonResult.recommendation,
      })
      .returning();

    const response = NextResponse.json({
      comparison: newComparison,
      summary: comparisonResult.summary,
    }, { status: 201 });
    return addRateLimitHeadersToResponse(response, orgId, plan);

  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error creating comparison:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
