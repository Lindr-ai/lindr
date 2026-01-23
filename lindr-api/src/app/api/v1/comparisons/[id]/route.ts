import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { evalComparisons, evalRuns } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { formatComparisonSummary } from '@/lib/evals/comparison';
import type { ComparisonResult, DimensionDiff } from '@/lib/evals/comparison';

// GET /api/v1/comparisons/[id] - Get a single comparison with full details
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { id } = await params;

    const comparison = await db.query.evalComparisons.findFirst({
      where: and(
        eq(evalComparisons.id, id),
        eq(evalComparisons.orgId, orgId)
      ),
    });

    if (!comparison) {
      return NextResponse.json(
        { error: 'Comparison not found' },
        { status: 404 }
      );
    }

    // Fetch associated eval runs
    const [baselineRun, candidateRun] = await Promise.all([
      db.query.evalRuns.findFirst({
        where: eq(evalRuns.id, comparison.baselineEvalId),
      }),
      db.query.evalRuns.findFirst({
        where: eq(evalRuns.id, comparison.candidateEvalId),
      }),
    ]);

    // Generate summary from stored diff data
    const diff = comparison.diff as Record<string, DimensionDiff> | null;
    const summary = {
      improvedDimensions: [] as string[],
      regressedDimensions: [] as string[],
      unchangedDimensions: [] as string[],
    };

    if (diff) {
      for (const [dim, data] of Object.entries(diff)) {
        if (data.direction === 'toward_target') {
          summary.improvedDimensions.push(dim);
        } else if (data.direction === 'away_from_target') {
          summary.regressedDimensions.push(dim);
        } else {
          summary.unchangedDimensions.push(dim);
        }
      }
    }

    // Format human-readable summary
    const formattedSummary = formatComparisonSummary({
      diff: diff ?? {},
      overallImprovement: comparison.overallImprovement ?? 0,
      recommendation: (comparison.recommendation as 'ship' | 'review' | 'reject') ?? 'review',
      summary,
    });

    const response = NextResponse.json({
      comparison,
      baselineRun,
      candidateRun,
      summary,
      formattedSummary,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching comparison:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/v1/comparisons/[id] - Delete a comparison
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { id } = await params;

    const comparison = await db.query.evalComparisons.findFirst({
      where: and(
        eq(evalComparisons.id, id),
        eq(evalComparisons.orgId, orgId)
      ),
    });

    if (!comparison) {
      return NextResponse.json(
        { error: 'Comparison not found' },
        { status: 404 }
      );
    }

    await db.delete(evalComparisons).where(eq(evalComparisons.id, id));

    const response = NextResponse.json({ success: true });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error deleting comparison:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
