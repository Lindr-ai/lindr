import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { evalRuns, evalResults } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

// GET /api/v1/evals/[id] - Get a single eval run with results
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

    const evalRun = await db.query.evalRuns.findFirst({
      where: and(
        eq(evalRuns.id, id),
        eq(evalRuns.orgId, orgId)
      ),
    });

    if (!evalRun) {
      return NextResponse.json(
        { error: 'Eval run not found' },
        { status: 404 }
      );
    }

    // Fetch associated results
    const { searchParams } = new URL(request.url);
    const includeResults = searchParams.get('includeResults') !== 'false';

    let results = null;
    if (includeResults) {
      results = await db.query.evalResults.findMany({
        where: eq(evalResults.evalRunId, id),
        orderBy: (evalResults, { asc }) => [asc(evalResults.createdAt)],
      });
    }

    const response = NextResponse.json({
      evalRun,
      results: includeResults ? results : undefined,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching eval run:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/v1/evals/[id] - Delete an eval run and its results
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

    const evalRun = await db.query.evalRuns.findFirst({
      where: and(
        eq(evalRuns.id, id),
        eq(evalRuns.orgId, orgId)
      ),
    });

    if (!evalRun) {
      return NextResponse.json(
        { error: 'Eval run not found' },
        { status: 404 }
      );
    }

    // Delete results first (foreign key constraint)
    await db.delete(evalResults).where(eq(evalResults.evalRunId, id));

    // Delete the eval run
    await db.delete(evalRuns).where(eq(evalRuns.id, id));

    const response = NextResponse.json({ success: true });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error deleting eval run:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
