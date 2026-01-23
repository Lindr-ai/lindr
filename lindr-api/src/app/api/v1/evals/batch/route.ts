import { NextRequest, NextResponse } from 'next/server';
import { verifyAuthWithRateLimit, addRateLimitHeadersToResponse } from '@/lib/auth/verify';
import { db } from '@/db';
import { evalRuns, evalResults, evalDatasets, personas, monitors } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { runBatchEval, type EvalSample, EVAL_CONTEXTS, type EvalContext } from '@/lib/evals/batch-eval';
import { proxyToProvider, parseNonStreamedResponse, type ProviderType } from '@/lib/gateway/proxy';
import { enforceEvalLimit } from '@/lib/billing/enforce';
import { recordEvalRun } from '@/lib/billing/usage';
import { PlanLimitError } from '@/lib/errors';

const batchEvalSchema = z.object({
  name: z.string().min(1).max(100),
  personaId: z.string().uuid(),
  context: z.enum(['professional', 'casual', 'customer_support', 'sales', 'technical']),
  datasetId: z.string().uuid().optional(),
  checkpointId: z.string().uuid().optional(),
  projectId: z.string().uuid().optional(),
  modelName: z.string().optional(),
  monitorId: z.string().uuid().optional(),
  // Alternative to datasetId: provide samples directly
  samples: z.array(z.object({
    id: z.string(),
    content: z.string(),
    messages: z.array(z.object({
      role: z.string(),
      content: z.string(),
    })).min(1).optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })).optional(),
  options: z.object({
    concurrency: z.number().min(1).max(50).optional(),
    generationConcurrency: z.number().min(1).max(20).optional(),
  }).optional(),
});

type PromptMessage = { role: string; content: string };
type DatasetPrompt = { id: string; messages: PromptMessage[]; category?: string };

function extractPreCollectedResponse(prompt: DatasetPrompt): {
  responseContent: string;
  inputMessages: PromptMessage[];
} | null {
  for (let i = prompt.messages.length - 1; i >= 0; i -= 1) {
    const message = prompt.messages[i];
    if (message.role === 'assistant') {
      const responseContent = message.content?.trim() ?? '';
      if (!responseContent) {
        return null;
      }
      return {
        responseContent,
        inputMessages: prompt.messages.slice(0, i),
      };
    }
  }
  return null;
}

async function generateSamplesFromPrompts(
  prompts: DatasetPrompt[],
  monitor: typeof monitors.$inferSelect,
  modelName: string | undefined,
  concurrency: number
): Promise<EvalSample[]> {
  const samples: EvalSample[] = [];

  for (let i = 0; i < prompts.length; i += concurrency) {
    const batch = prompts.slice(i, i + concurrency);
    const batchResults = await Promise.allSettled(
      batch.map(async (prompt) => {
        const body = {
          model: modelName ?? monitor.model ?? 'gpt-4',
          messages: prompt.messages,
          stream: false,
        };

        const { response: providerResponse } = await proxyToProvider({
          provider: monitor.providerType as ProviderType,
          path: '/v1/chat/completions',
          body,
          headers: new Headers(),
          monitor,
        });

        if (!providerResponse.ok) {
          const errorText = await providerResponse.text();
          throw new Error(`Provider error (${providerResponse.status}): ${errorText}`);
        }

        const responseData = await providerResponse.json();
        const parsed = parseNonStreamedResponse(responseData);
        const content = parsed.content?.trim() ?? '';

        if (!content) {
          throw new Error('Provider returned empty content');
        }

        return {
          id: prompt.id,
          content,
          messages: prompt.messages,
          metadata: {
            category: prompt.category,
            source: 'generated',
          },
        } as EvalSample;
      })
    );

    for (let j = 0; j < batchResults.length; j += 1) {
      const result = batchResults[j];
      const prompt = batch[j];

      if (result.status === 'fulfilled') {
        samples.push(result.value);
      } else {
        const errorMessage = result.reason instanceof Error
          ? result.reason.message
          : 'Unknown provider error';

        samples.push({
          id: prompt.id,
          content: '',
          messages: prompt.messages,
          metadata: {
            category: prompt.category,
            source: 'generated',
            generationError: errorMessage,
          },
        });
      }
    }
  }

  return samples;
}

// POST /api/v1/evals/batch - Run a batch evaluation
export async function POST(request: NextRequest) {
  let orgId: string | undefined;
  let plan: string | undefined;

  try {
    // Auth + rate limiting + usage tracking
    const authResult = await verifyAuthWithRateLimit(request);
    if (authResult instanceof NextResponse) {
      return authResult;
    }
    orgId = authResult.orgId;
    plan = authResult.plan;

    // Enforce eval limit before creating
    await enforceEvalLimit(orgId);

    const body = await request.json();
    const validated = batchEvalSchema.parse(body);

    // Must provide either datasetId or samples
    if (!validated.datasetId && !validated.samples) {
      return NextResponse.json(
        { error: 'Either datasetId or samples must be provided' },
        { status: 400 }
      );
    }

    // Get persona with dimensions
    const persona = await db.query.personas.findFirst({
      where: and(
        eq(personas.id, validated.personaId),
        eq(personas.orgId, orgId)
      ),
    });

    if (!persona) {
      return NextResponse.json(
        { error: 'Persona not found' },
        { status: 404 }
      );
    }

    // Get samples from dataset or use provided samples
    let samples: EvalSample[] = [];

    if (validated.datasetId) {
      const dataset = await db.query.evalDatasets.findFirst({
        where: and(
          eq(evalDatasets.id, validated.datasetId),
          eq(evalDatasets.orgId, orgId)
        ),
      });

      if (!dataset) {
        return NextResponse.json(
          { error: 'Dataset not found' },
          { status: 404 }
        );
      }

      const prompts = dataset.prompts as DatasetPrompt[];
      const promptsNeedingGeneration: DatasetPrompt[] = [];

      for (const prompt of prompts) {
        const preCollected = extractPreCollectedResponse(prompt);

        if (preCollected) {
          samples.push({
            id: prompt.id,
            content: preCollected.responseContent,
            messages: preCollected.inputMessages,
            metadata: { category: prompt.category, source: 'dataset' },
          });
        } else {
          promptsNeedingGeneration.push(prompt);
        }
      }

      if (promptsNeedingGeneration.length > 0) {
        if (!validated.monitorId) {
          return NextResponse.json(
            { error: 'monitorId is required to run model prompts without pre-collected responses' },
            { status: 400 }
          );
        }

        const monitor = await db.query.monitors.findFirst({
          where: and(eq(monitors.id, validated.monitorId), eq(monitors.orgId, orgId)),
        });

        if (!monitor) {
          return NextResponse.json(
            { error: 'Monitor not found' },
            { status: 404 }
          );
        }

        const generationConcurrency = validated.options?.generationConcurrency
          ?? validated.options?.concurrency
          ?? 10;

        const generatedSamples = await generateSamplesFromPrompts(
          promptsNeedingGeneration,
          monitor,
          validated.modelName,
          generationConcurrency
        );

        samples = samples.concat(generatedSamples);
      }
    } else {
      samples = validated.samples!;
    }

    if (samples.length === 0) {
      return NextResponse.json(
        { error: 'No valid samples to evaluate' },
        { status: 400 }
      );
    }

    // Create eval run record
    const [evalRun] = await db
      .insert(evalRuns)
      .values({
        orgId,
        personaId: validated.personaId,
        datasetId: validated.datasetId,
        checkpointId: validated.checkpointId,
        projectId: validated.projectId,
        name: validated.name,
        modelName: validated.modelName,
        context: validated.context,
        status: 'running',
        sampleCount: samples.length,
      })
      .returning();

    // Record eval run for usage tracking (non-blocking)
    recordEvalRun(orgId).catch(() => {});

    try {
      // Run batch evaluation with context normalization
      const batchResult = await runBatchEval(samples, {
        targetDimensions: persona.dimensions,
        tolerances: persona.tolerances ?? undefined,
        concurrency: validated.options?.concurrency,
        context: validated.context,
      });

      // Store individual results
      const sampleById = new Map(samples.map((sample) => [sample.id, sample]));

      const resultInserts = batchResult.results
        .filter((result) => !result.error)
        .map((result) => {
          const sample = sampleById.get(result.sampleId);
          return {
            evalRunId: evalRun.id,
            sampleId: result.sampleId,
            inputPrompt: sample?.messages?.length ? { messages: sample.messages } : undefined,
            responseContent: sample?.content,
            scores: result.scores,
            confidence: result.confidence,
            overallConfidence: result.overallConfidence,
            drift: result.drift,
            driftDetails: result.driftDetails,
            flagged: result.flagged,
            flagReason: result.flagReason,
          };
        });

      if (resultInserts.length > 0) {
        await db.insert(evalResults).values(resultInserts);
      }

      // Update eval run with summary
      await db
        .update(evalRuns)
        .set({
          status: 'completed',
          avgScores: batchResult.summary.avgScores,
          avgDrift: batchResult.summary.avgDrift,
          flaggedCount: batchResult.summary.flaggedCount,
          completedAt: new Date(),
        })
        .where(eq(evalRuns.id, evalRun.id));

      // Fetch updated run
      const completedRun = await db.query.evalRuns.findFirst({
        where: eq(evalRuns.id, evalRun.id),
      });

      const response = NextResponse.json({
        evalRun: completedRun,
        summary: batchResult.summary,
      }, { status: 201 });
      return addRateLimitHeadersToResponse(response, orgId!, plan!);

    } catch (evalError) {
      // Update run as failed
      await db
        .update(evalRuns)
        .set({
          status: 'failed',
          errorMessage: evalError instanceof Error ? evalError.message : 'Unknown error',
        })
        .where(eq(evalRuns.id, evalRun.id));

      throw evalError;
    }

  } catch (error) {
    if (error instanceof PlanLimitError) {
      return NextResponse.json(error.toJSON(), { status: error.status });
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Validation error', details: error.issues },
        { status: 400 }
      );
    }
    console.error('Error running batch eval:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
