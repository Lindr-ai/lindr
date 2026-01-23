import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { chatbotAnalyses } from '@/db/schema';

interface RouteParams {
  params: Promise<{ slug: string }>;
}

/**
 * GET /api/v1/public/analyze-chatbot/[slug]
 *
 * Poll for chatbot analysis results by share slug.
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { slug } = await params;

    if (!slug || slug.length < 5) {
      return NextResponse.json(
        { error: 'Invalid slug' },
        { status: 400 }
      );
    }

    // Find the analysis by slug
    const analysis = await db.query.chatbotAnalyses.findFirst({
      where: eq(chatbotAnalyses.shareSlug, slug),
    });

    if (!analysis) {
      return NextResponse.json(
        { error: 'Analysis not found' },
        { status: 404 }
      );
    }

    // Build response based on status
    const baseResponse = {
      slug: analysis.shareSlug,
      url: analysis.url,
      status: analysis.status,
      createdAt: analysis.createdAt.toISOString(),
    };

    switch (analysis.status) {
      case 'pending':
        return NextResponse.json({
          ...baseResponse,
          message: 'Analysis is queued and will start shortly.',
        });

      case 'analyzing':
        return NextResponse.json({
          ...baseResponse,
          message: 'Analyzing chatbot conversation...',
        });

      case 'completed':
        return NextResponse.json({
          ...baseResponse,
          widgetType: analysis.widgetType,
          scores: analysis.scores,
          confidence: analysis.confidence,
          overallConfidence: analysis.overallConfidence,
          summary: analysis.summary,
          conversationLog: analysis.conversationLog,
          completedAt: analysis.completedAt?.toISOString(),
        });

      case 'failed':
        return NextResponse.json({
          ...baseResponse,
          error: analysis.errorMessage || 'Analysis failed. The website may not have a detectable chatbot.',
        });

      default:
        return NextResponse.json(baseResponse);
    }
  } catch (error) {
    console.error('[Chatbot Analyzer] Error fetching results:', error);
    return NextResponse.json(
      { error: 'Failed to fetch results' },
      { status: 500 }
    );
  }
}

/**
 * OPTIONS handler for CORS preflight
 */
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
