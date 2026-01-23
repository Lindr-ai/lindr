import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { getDatasetTemplateById } from '@/lib/datasets/templates';
import { NotFoundError } from '@/lib/errors';

/**
 * GET /api/v1/datasets/templates/:id
 *
 * Returns a specific dataset template by ID.
 */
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
    const template = getDatasetTemplateById(id);

    if (!template) {
      throw new NotFoundError('Dataset template not found');
    }

    const response = NextResponse.json(template);
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error('Error fetching dataset template:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
