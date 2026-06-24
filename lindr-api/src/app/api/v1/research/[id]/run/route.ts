import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { researchExperiments } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { runExperiment, generateConditionMatrix, estimateCost } from '@/lib/research/experiment-runner';

// POST /api/v1/research/[id]/run - Start running an experiment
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

    if (experiment.status === 'running') {
      return NextResponse.json({ error: 'Experiment is already running' }, { status: 400 });
    }

    if (experiment.status === 'completed') {
      return NextResponse.json(
        { error: 'Experiment has already completed. Create a new experiment to run again.' },
        { status: 400 }
      );
    }

    // Get cost estimate before running
    const costEstimate = estimateCost(experiment.config);
    const conditionMatrix = generateConditionMatrix(experiment.config);

    // Start experiment in background (don't await)
    // In production, this would be a proper job queue
    runExperiment(id, {
      onProgress: (progress) => {
        // Could emit via WebSocket or SSE
        console.log(`[Experiment ${id}] Progress:`, progress);
      },
      onSampleComplete: (sample, result, error) => {
        if (error) {
          console.error(`[Experiment ${id}] Sample failed:`, sample.promptId, error);
        }
      },
      onError: (error, sample) => {
        console.error(`[Experiment ${id}] Error:`, error.message, sample?.promptId);
      },
    }).catch((error) => {
      console.error(`[Experiment ${id}] Fatal error:`, error);
    });

    const response = NextResponse.json({
      message: 'Experiment started',
      experimentId: id,
      conditionMatrix: {
        totalConditions: conditionMatrix.totalConditions,
        totalSamples: conditionMatrix.totalSamples,
        samplesPerCondition: conditionMatrix.samplesPerCondition,
      },
      costEstimate,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error starting research experiment:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// GET /api/v1/research/[id]/run - Get run preview (cost estimate, condition matrix)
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

    const costEstimate = estimateCost(experiment.config);
    const conditionMatrix = generateConditionMatrix(experiment.config);

    const response = NextResponse.json({
      experimentId: id,
      status: experiment.status,
      conditionMatrix: {
        totalConditions: conditionMatrix.totalConditions,
        totalSamples: conditionMatrix.totalSamples,
        samplesPerCondition: conditionMatrix.samplesPerCondition,
        conditions: conditionMatrix.conditions.map((c) => ({
          key: c.key,
          model: c.model.displayName ?? c.model.model,
          provider: c.model.provider,
          temperature: c.temperature,
          systemPrompt: c.systemPrompt.name,
          contextLength: c.contextLength.name,
        })),
      },
      costEstimate,
    });
    return addRateLimitHeadersToResponse(response, orgId, plan);
  } catch (error) {
    console.error('Error getting run preview:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
