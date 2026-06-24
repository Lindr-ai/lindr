/**
 * Validation Analysis API
 *
 * GET /api/v1/validation/[id]/analysis - Get analysis results
 * POST /api/v1/validation/[id]/analysis - Run analysis
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { validationStudies, validationSamples } from '@/db/schema';
import { eq, count, and, isNotNull } from 'drizzle-orm';
import {
  generateValidationResults,
  computeLindrHumanCorrelation,
  computeKrippendorffsAlpha,
  computeFleissKappa,
  assessDiscriminantValidity,
  runAblationStudy,
  computeSignalCorrelations,
  computeDimensionICC,
} from '@/lib/validation';
import { DIMENSIONS } from '@/lib/analysis/types';
import type { StudyProgress, ValidationStudyResults } from '@/lib/validation/types';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// =============================================================================
// GET - Get Analysis Results
// =============================================================================

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const sections = searchParams.get('sections')?.split(',') ?? ['all'];

    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!study) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    // Check if we have cached results
    if (study.results && !searchParams.has('recompute')) {
      return NextResponse.json({
        studyId: id,
        status: study.status,
        results: study.results,
        cached: true,
      });
    }

    // Check if we have enough data
    const [sampleStats] = await db
      .select({ count: count() })
      .from(validationSamples)
      .where(
        and(
          eq(validationSamples.studyId, id),
          isNotNull(validationSamples.humanRatings)
        )
      );

    if ((sampleStats?.count ?? 0) < 10) {
      return NextResponse.json({
        studyId: id,
        status: study.status,
        message: 'Not enough annotated samples for analysis',
        annotatedSamples: sampleStats?.count ?? 0,
        minimumRequired: 10,
      });
    }

    // Compute requested analysis sections
    const results: Partial<ValidationStudyResults> = {};

    if (sections.includes('all') || sections.includes('correlation')) {
      results.humanLindrCorrelation = await computeLindrHumanCorrelation(id);
    }

    if (sections.includes('all') || sections.includes('agreement')) {
      const alpha = await computeKrippendorffsAlpha(id);
      const kappa = await computeFleissKappa(id);

      results.interAnnotatorAgreement = {
        krippendorffsAlpha: alpha,
        fleissKappa: kappa,
        averagePairwiseCorrelation: alpha,
        perDimensionAgreement: {} as Record<string, number>,
      };
    }

    if (sections.includes('all') || sections.includes('validity')) {
      results.discriminantValidity = await assessDiscriminantValidity(id);
    }

    if (sections.includes('all') || sections.includes('signal')) {
      results.signalAnalysis = await computeSignalCorrelations(id);
    }

    return NextResponse.json({
      studyId: id,
      status: study.status,
      results,
      cached: false,
    });
  } catch (error) {
    console.error('Error getting analysis:', error);
    return NextResponse.json(
      { error: 'Failed to get analysis' },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST - Run Full Analysis
// =============================================================================

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;
    const body = await request.json();

    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!study) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    // Check if we have enough data
    const [sampleStats] = await db
      .select({ count: count() })
      .from(validationSamples)
      .where(
        and(
          eq(validationSamples.studyId, id),
          isNotNull(validationSamples.humanRatings)
        )
      );

    if ((sampleStats?.count ?? 0) < 10) {
      return NextResponse.json(
        {
          error: 'Not enough annotated samples',
          annotatedSamples: sampleStats?.count ?? 0,
          minimumRequired: 10,
        },
        { status: 400 }
      );
    }

    // Update status
    await db
      .update(validationStudies)
      .set({
        status: 'analyzing',
        progress: {
          ...(study.progress as StudyProgress ?? {}),
          analysisStartedAt: new Date().toISOString(),
        },
        updatedAt: new Date(),
      })
      .where(eq(validationStudies.id, id));

    // Run full analysis
    const results = await generateValidationResults(id);

    // Store results
    await db
      .update(validationStudies)
      .set({
        status: 'completed',
        results: {
          humanLindrCorrelation: {
            overall: results.humanLindrCorrelation.overall.r,
            perDimension: Object.fromEntries(
              DIMENSIONS.map(d => [d, results.humanLindrCorrelation.perDimension[d].r])
            ),
          },
          testRetestICC: Object.fromEntries(
            DIMENSIONS.map(d => [d, results.testRetestReliability.icc[d].icc])
          ),
          interAnnotatorAgreement: {
            krippendorffsAlpha: results.interAnnotatorAgreement.krippendorffsAlpha,
            averagePairwiseCorrelation: results.interAnnotatorAgreement.averagePairwiseCorrelation,
          },
          factorAnalysis: {
            cfi: results.factorAnalysis.cfi,
            rmsea: results.factorAnalysis.rmsea,
            factorLoadings: results.factorAnalysis.factorLoadings,
          },
          discriminantValidity: {
            maxInterDimensionCorrelation: results.discriminantValidity.maxCorrelation.value,
            htmtRatios: results.discriminantValidity.htmtRatios,
          },
          signalCorrelations: Object.fromEntries(
            results.signalAnalysis.map(s => [
              s.signal,
              {
                correlationWithHuman: s.correlationWithHuman.r,
                ablationImpact: s.ablationImpact.performanceDrop,
              },
            ])
          ),
        },
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(validationStudies.id, id));

    return NextResponse.json({
      studyId: id,
      status: 'completed',
      results,
      assessment: results.overallAssessment,
    });
  } catch (error) {
    console.error('Error running analysis:', error);

    // Update status to failed
    const { id } = await params;
    await db
      .update(validationStudies)
      .set({ status: 'failed', updatedAt: new Date() })
      .where(eq(validationStudies.id, id));

    return NextResponse.json(
      { error: 'Failed to run analysis' },
      { status: 500 }
    );
  }
}
