import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { researchExperiments } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { exportExperiment, exportToCSV, exportVisualizationData, generateMarkdownSummary } from '@/lib/research/export';

// GET /api/v1/research/[id]/export - Export experiment data
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const experiment = await db.query.researchExperiments.findFirst({
      where: eq(researchExperiments.id, id),
    });

    if (!experiment) {
      return NextResponse.json({ error: 'Experiment not found' }, { status: 404 });
    }

    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') ?? 'json';

    switch (format) {
      case 'csv': {
        const csv = await exportToCSV(id, {
          includeResponseContent: searchParams.get('includeContent') === 'true',
          includeSignalBreakdown: searchParams.get('includeSignals') === 'true',
        });

        return new NextResponse(csv, {
          headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition': `attachment; filename="${experiment.name.replace(/[^a-zA-Z0-9]/g, '_')}_data.csv"`,
          },
        });
      }

      case 'markdown': {
        const markdown = await generateMarkdownSummary(id);

        return new NextResponse(markdown, {
          headers: {
            'Content-Type': 'text/markdown',
            'Content-Disposition': `attachment; filename="${experiment.name.replace(/[^a-zA-Z0-9]/g, '_')}_summary.md"`,
          },
        });
      }

      case 'json':
      default: {
        const data = await exportVisualizationData(id);
        const response = NextResponse.json(data);
        return addRateLimitHeadersToResponse(response, orgId, plan);
      }
    }
  } catch (error) {
    console.error('Error exporting research experiment:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST /api/v1/research/[id]/export - Export multiple formats at once
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    const { orgId, plan } = authResult;

    const experiment = await db.query.researchExperiments.findFirst({
      where: eq(researchExperiments.id, id),
    });

    if (!experiment) {
      return NextResponse.json({ error: 'Experiment not found' }, { status: 404 });
    }

    const body = await request.json();
    const formats = body.formats ?? ['json'];

    const validFormats = formats.filter((f: string) =>
      ['csv', 'json', 'markdown'].includes(f)
    ) as ('csv' | 'json' | 'markdown')[];

    if (validFormats.length === 0) {
      return NextResponse.json(
        { error: 'Invalid formats. Choose from: csv, json, markdown' },
        { status: 400 }
      );
    }

    const result = await exportExperiment(id, validFormats);

    const response = NextResponse.json({
      experimentId: id,
      experimentName: experiment.name,
      formats: validFormats,
      data: result,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error exporting research experiment:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
