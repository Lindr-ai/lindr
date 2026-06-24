/**
 * Validation Study Run API
 *
 * GET /api/v1/validation/[id]/run - Get sampling preview
 * POST /api/v1/validation/[id]/run - Start sampling
 */

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { validationStudies } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { runValidationSampling } from '@/lib/validation/experiment-runner';
import type { StudyConfig } from '@/lib/validation/types';

interface RouteParams {
  params: Promise<{ id: string }>;
}

// =============================================================================
// GET - Preview Sampling
// =============================================================================

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!study) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    const config = study.config as StudyConfig;

    // Calculate condition matrix size
    const llmConfig = config.llmConfig;
    let conditionCount = 0;
    let estimatedLLMSamples = 0;

    if (llmConfig) {
      conditionCount =
        llmConfig.models.length *
        llmConfig.temperatures.length *
        llmConfig.systemPrompts.length;

      estimatedLLMSamples = conditionCount * llmConfig.samplesPerCondition;
    }

    // Estimate API costs (rough estimates)
    const costPerSample = {
      openai: 0.015,
      anthropic: 0.012,
      google: 0.00125,
      together: 0.0009,
    };

    let estimatedCost = 0;
    if (llmConfig) {
      for (const model of llmConfig.models) {
        const samplesPerModel = estimatedLLMSamples / llmConfig.models.length;
        const rate = costPerSample[model.provider as keyof typeof costPerSample] ?? 0.01;
        estimatedCost += samplesPerModel * rate;
      }
    }

    // Estimate time (assuming 2 seconds per sample)
    const totalSamples =
      config.targetSamples.llm +
      config.targetSamples.synthetic +
      config.targetSamples.edgeCases;

    const estimatedTimeMinutes = Math.ceil(totalSamples * 2 / 60);

    return NextResponse.json({
      studyId: id,
      status: study.status,
      preview: {
        targetSamples: config.targetSamples,
        conditionMatrix: {
          models: llmConfig?.models.length ?? 0,
          temperatures: llmConfig?.temperatures.length ?? 0,
          systemPrompts: llmConfig?.systemPrompts.length ?? 0,
          totalConditions: conditionCount,
          samplesPerCondition: llmConfig?.samplesPerCondition ?? 0,
          estimatedLLMSamples,
        },
        estimates: {
          totalSamples,
          estimatedCostUSD: Math.round(estimatedCost * 100) / 100,
          estimatedTimeMinutes,
        },
      },
    });
  } catch (error) {
    console.error('Error generating preview:', error);
    return NextResponse.json(
      { error: 'Failed to generate preview' },
      { status: 500 }
    );
  }
}

// =============================================================================
// POST - Start Sampling
// =============================================================================

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { id } = await params;

    const study = await db.query.validationStudies.findFirst({
      where: eq(validationStudies.id, id),
    });

    if (!study) {
      return NextResponse.json(
        { error: 'Study not found' },
        { status: 404 }
      );
    }

    // Check status
    if (study.status !== 'draft') {
      return NextResponse.json(
        { error: `Cannot start sampling for study in status: ${study.status}` },
        { status: 400 }
      );
    }

    // Start sampling in background (non-blocking)
    // In production, this would use a job queue
    runValidationSampling(id, {
      onProgress: (progress) => {
        console.log(`Sampling progress: ${progress.completedSamples}/${progress.totalSamples}`);
      },
      onError: (error, context) => {
        console.error(`Sampling error in ${context}:`, error);
      },
    }).catch((error) => {
      console.error('Sampling failed:', error);
      // Update study status to failed
      db.update(validationStudies)
        .set({ status: 'failed', updatedAt: new Date() })
        .where(eq(validationStudies.id, id))
        .execute();
    });

    // Return immediately
    return NextResponse.json({
      message: 'Sampling started',
      studyId: id,
      status: 'sampling',
    });
  } catch (error) {
    console.error('Error starting sampling:', error);
    return NextResponse.json(
      { error: 'Failed to start sampling' },
      { status: 500 }
    );
  }
}
