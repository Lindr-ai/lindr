import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import {
  DATASET_TEMPLATES,
  DATASET_TEMPLATE_CATEGORIES,
  getDatasetTemplatesByCategory,
  getDatasetTemplatesGroupedByCategory,
  getDatasetTemplateByPersonaId,
  type DatasetTemplateCategory,
} from '@/lib/datasets/templates';

/**
 * GET /api/v1/datasets/templates
 *
 * Returns pre-built dataset templates with prompts matched to persona templates.
 *
 * Query parameters:
 * - category: Filter by category (customer_experience, revenue_sales, regulated_industries, internal_operations)
 * - grouped: If "true", returns templates grouped by category
 * - personaTemplateId: Filter by matching persona template ID
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category') as DatasetTemplateCategory | null;
    const grouped = searchParams.get('grouped') === 'true';
    const personaTemplateId = searchParams.get('personaTemplateId');

    let templates;

    if (personaTemplateId) {
      const template = getDatasetTemplateByPersonaId(personaTemplateId);
      templates = template ? [template] : [];
    } else if (grouped) {
      templates = getDatasetTemplatesGroupedByCategory();
    } else if (category && category in DATASET_TEMPLATE_CATEGORIES) {
      templates = getDatasetTemplatesByCategory(category);
    } else {
      templates = DATASET_TEMPLATES;
    }

    const response = NextResponse.json({
      templates,
      categories: DATASET_TEMPLATE_CATEGORIES,
    });

    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error fetching dataset templates:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
