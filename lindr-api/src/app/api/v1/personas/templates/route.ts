import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import {
  PERSONA_TEMPLATES,
  PERSONA_TEMPLATE_CATEGORIES,
  getTemplatesByCategory,
  getTemplatesGroupedByCategory,
  type PersonaTemplateCategory,
} from '@/lib/persona/templates';

/**
 * GET /api/v1/personas/templates
 *
 * Returns pre-built persona templates for common enterprise use cases.
 *
 * Query parameters:
 * - category: Filter by category (customer_experience, revenue_sales, regulated_industries, internal_operations)
 * - grouped: If "true", returns templates grouped by category
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category') as PersonaTemplateCategory | null;
    const grouped = searchParams.get('grouped') === 'true';

    let templates;

    if (grouped) {
      templates = getTemplatesGroupedByCategory();
    } else if (category && category in PERSONA_TEMPLATE_CATEGORIES) {
      templates = getTemplatesByCategory(category);
    } else {
      templates = PERSONA_TEMPLATES;
    }

    const response = NextResponse.json({
      templates,
      categories: PERSONA_TEMPLATE_CATEGORIES,
    });

    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching persona templates:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
