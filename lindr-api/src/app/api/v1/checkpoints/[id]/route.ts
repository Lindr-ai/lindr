import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { modelCheckpoints, evalRuns } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

// GET /api/v1/checkpoints/[id] - Get a single checkpoint with associated eval runs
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

    const checkpoint = await db.query.modelCheckpoints.findFirst({
      where: and(
        eq(modelCheckpoints.id, id),
        eq(modelCheckpoints.orgId, orgId)
      ),
    });

    if (!checkpoint) {
      return NextResponse.json(
        { error: 'Checkpoint not found' },
        { status: 404 }
      );
    }

    // Fetch associated eval runs
    const { searchParams } = new URL(request.url);
    const includeEvalRuns = searchParams.get('includeEvalRuns') !== 'false';

    let runs = null;
    if (includeEvalRuns) {
      runs = await db.query.evalRuns.findMany({
        where: eq(evalRuns.checkpointId, id),
        orderBy: (evalRuns, { desc }) => [desc(evalRuns.createdAt)],
      });
    }

    const response = NextResponse.json({
      checkpoint,
      evalRuns: includeEvalRuns ? runs : undefined,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching checkpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE /api/v1/checkpoints/[id] - Delete a checkpoint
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

    const checkpoint = await db.query.modelCheckpoints.findFirst({
      where: and(
        eq(modelCheckpoints.id, id),
        eq(modelCheckpoints.orgId, orgId)
      ),
    });

    if (!checkpoint) {
      return NextResponse.json(
        { error: 'Checkpoint not found' },
        { status: 404 }
      );
    }

    // Check if checkpoint is referenced by eval runs
    const referencingRuns = await db.query.evalRuns.findFirst({
      where: eq(evalRuns.checkpointId, id),
    });

    if (referencingRuns) {
      return NextResponse.json(
        { error: 'Cannot delete checkpoint that is referenced by eval runs' },
        { status: 400 }
      );
    }

    await db.delete(modelCheckpoints).where(eq(modelCheckpoints.id, id));

    const response = NextResponse.json({ success: true });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error deleting checkpoint:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
