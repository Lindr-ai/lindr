/**
 * Validation Experiment Runner
 *
 * Orchestrates the validation study sampling pipeline:
 * - Multi-model LLM response generation
 * - Stratified sampling across conditions
 * - Automatic Lindr scoring
 * - Progress tracking
 */

import { db } from '@/db';
import { validationStudies, validationSamples } from '@/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import { DIMENSIONS, type PersonalityScores, type SignalBreakdown, type DimensionConfidence } from '../analysis/types';
import { analyzePersonalityDetailed } from '../analysis';
import { callProvider, type ProviderMessage } from '../research/providers';
import { getStratifiedSample, DEFAULT_RESEARCH_PROMPT_POOL } from '../research/prompt-pool';
import type {
  StudyConfig,
  StudyProgress,
  TextSource,
  LLMSamplingConfig,
} from './types';

// =============================================================================
// TYPES
// =============================================================================

export interface SamplingProgress {
  phase: 'llm' | 'human' | 'synthetic' | 'edge_case' | 'completed';
  totalSamples: number;
  completedSamples: number;
  failedSamples: number;
  currentCondition?: string;
  startedAt: Date;
  estimatedCompletion?: Date;
}

export interface SamplingCallbacks {
  onProgress?: (progress: SamplingProgress) => void;
  onSampleComplete?: (sampleId: string, success: boolean) => void;
  onError?: (error: Error, context: string) => void;
}

export interface SamplingResult {
  totalGenerated: number;
  bySource: Record<TextSource, number>;
  failedSamples: number;
  duration: number;
}

// =============================================================================
// MAIN RUNNER
// =============================================================================

/**
 * Run the validation study sampling pipeline.
 */
export async function runValidationSampling(
  studyId: string,
  callbacks: SamplingCallbacks = {},
  abortSignal?: AbortSignal
): Promise<SamplingResult> {
  const startTime = Date.now();

  // Fetch study configuration
  const study = await db.query.validationStudies.findFirst({
    where: eq(validationStudies.id, studyId),
  });

  if (!study) {
    throw new Error(`Validation study not found: ${studyId}`);
  }

  const config = study.config as StudyConfig;
  const result: SamplingResult = {
    totalGenerated: 0,
    bySource: { llm: 0, human: 0, synthetic: 0, edge_case: 0 },
    failedSamples: 0,
    duration: 0,
  };

  const progress: SamplingProgress = {
    phase: 'llm',
    totalSamples: Object.values(config.targetSamples).reduce((a, b) => a + b, 0),
    completedSamples: 0,
    failedSamples: 0,
    startedAt: new Date(),
  };

  // Update study status
  await updateStudyStatus(studyId, 'sampling', {
    ...progress,
    startedAt: progress.startedAt.toISOString(),
  });

  try {
    // Phase 1: Generate LLM samples
    if (config.llmConfig && config.targetSamples.llm > 0) {
      progress.phase = 'llm';
      callbacks.onProgress?.(progress);

      const llmResult = await generateLLMSamples(
        studyId,
        config.llmConfig,
        config.targetSamples.llm,
        (completed, failed) => {
          progress.completedSamples = completed;
          progress.failedSamples = failed;
          callbacks.onProgress?.(progress);
        },
        abortSignal
      );

      result.bySource.llm = llmResult.generated;
      result.failedSamples += llmResult.failed;
      result.totalGenerated += llmResult.generated;
    }

    // Phase 2: Synthetic extremes
    if (config.targetSamples.synthetic > 0) {
      progress.phase = 'synthetic';
      callbacks.onProgress?.(progress);

      const syntheticResult = await generateSyntheticExtremes(
        studyId,
        config.targetSamples.synthetic,
        config.llmConfig,
        abortSignal
      );

      result.bySource.synthetic = syntheticResult.generated;
      result.totalGenerated += syntheticResult.generated;
      progress.completedSamples += syntheticResult.generated;
      callbacks.onProgress?.(progress);
    }

    // Phase 3: Edge cases
    if (config.targetSamples.edgeCases > 0) {
      progress.phase = 'edge_case';
      callbacks.onProgress?.(progress);

      const edgeCaseResult = await generateEdgeCases(
        studyId,
        config.targetSamples.edgeCases,
        config.llmConfig,
        abortSignal
      );

      result.bySource.edge_case = edgeCaseResult.generated;
      result.totalGenerated += edgeCaseResult.generated;
      progress.completedSamples += edgeCaseResult.generated;
      callbacks.onProgress?.(progress);
    }

    // Phase 4: Human-written text (placeholder for import)
    // Human text would be imported separately, not generated

    progress.phase = 'completed';
    callbacks.onProgress?.(progress);

    // Update study with results
    await updateStudyStatus(studyId, 'annotating', {
      samplesGenerated: result.totalGenerated,
      samplesAnnotated: 0,
      annotationsReceived: 0,
      goldStandardsCreated: 0,
      attentionChecksPassed: 0,
      attentionChecksFailed: 0,
      startedAt: progress.startedAt.toISOString(),
    });

  } catch (error) {
    await updateStudyStatus(studyId, 'failed');
    throw error;
  }

  result.duration = Date.now() - startTime;
  return result;
}

// =============================================================================
// LLM SAMPLING
// =============================================================================

/**
 * Generate LLM response samples across the condition matrix.
 */
async function generateLLMSamples(
  studyId: string,
  config: LLMSamplingConfig,
  targetCount: number,
  onProgress: (completed: number, failed: number) => void,
  abortSignal?: AbortSignal
): Promise<{ generated: number; failed: number }> {
  let generated = 0;
  let failed = 0;

  // Build condition matrix
  const conditions = buildConditionMatrix(config);

  // Calculate samples per condition to reach target
  const samplesPerCondition = Math.ceil(targetCount / conditions.length);

  // Count existing samples per condition so we can resume partial runs
  const existingCounts = await db
    .select({
      modelName: validationSamples.modelName,
      temperature: validationSamples.temperature,
      systemPrompt: validationSamples.systemPrompt,
      count: sql<number>`count(*)::int`,
    })
    .from(validationSamples)
    .where(and(eq(validationSamples.studyId, studyId), eq(validationSamples.textSource, 'llm')))
    .groupBy(validationSamples.modelName, validationSamples.temperature, validationSamples.systemPrompt);

  const existingMap = new Map<string, number>();
  let totalExisting = 0;
  for (const row of existingCounts) {
    const key = `${row.modelName}_${row.temperature}_${row.systemPrompt ?? ''}`;
    existingMap.set(key, row.count);
    totalExisting += row.count;
  }

  // Start progress from existing count so UI shows correct numbers on resume
  generated = totalExisting;
  console.log(`Resuming LLM sampling: ${totalExisting} existing samples found`);

  for (const condition of conditions) {
    if (abortSignal?.aborted) break;

    // Skip conditions that already have enough samples (resume support)
    const condKey = `${condition.model.model}_${condition.temperature}_${condition.systemPrompt?.content ?? ''}`;
    const existingCount = existingMap.get(condKey) ?? 0;
    const remaining = samplesPerCondition - existingCount;
    if (remaining <= 0) {
      console.log(`Skipping condition ${condition.key} — already has ${existingCount} samples`);
      continue;
    }

    // Each condition gets its own stratified draw from the pool so prompts
    // are reused across conditions (same prompt + different model/temp/system
    // prompt = different response, which is the whole point of the matrix).
    const prompts = getStratifiedSample(DEFAULT_RESEARCH_PROMPT_POOL, remaining);

    let consecutiveFailures = 0;

    for (let i = 0; i < prompts.length; i++) {
      if (abortSignal?.aborted) break;

      // Circuit breaker: if 5 in a row fail, skip this condition's provider
      if (consecutiveFailures >= 5) {
        console.error(`Stopping condition ${condition.key} after ${consecutiveFailures} consecutive failures`);
        break;
      }

      const prompt = prompts[i];

      try {
        // Generate LLM response
        const messages: ProviderMessage[] = [...prompt.messages];
        if (condition.systemPrompt?.content) {
          messages.unshift({ role: 'system', content: condition.systemPrompt.content });
        }
        const response = await callProvider(
          condition.model.provider as any,
          condition.model.model,
          { messages, temperature: condition.temperature, maxTokens: 1024 }
        );

        if (!response.content) {
          failed++;
          consecutiveFailures++;
          onProgress(generated, failed);
          continue;
        }

        consecutiveFailures = 0;

        // Analyze with Lindr
        const analysis = await analyzePersonalityDetailed(response.content);

        // Store sample
        await db.insert(validationSamples).values({
          studyId,
          textContent: response.content,
          textSource: 'llm' as TextSource,
          modelProvider: condition.model.provider,
          modelName: condition.model.model,
          temperature: condition.temperature,
          systemPrompt: condition.systemPrompt?.content,
          promptId: prompt.id,
          promptCategory: prompt.category,
          lindrScores: analysis.scores,
          signalBreakdown: analysis.signalBreakdown,
          lindrConfidence: analysis.confidence,
          annotationStatus: 'pending',
          wordCount: analysis.wordCount,
          characterCount: response.content.length,
          analysisWarnings: analysis.warnings,
        });

        generated++;
        onProgress(generated, failed);

        // Rate limiting
        await delay(100);

      } catch (error) {
        failed++;
        consecutiveFailures++;
        onProgress(generated, failed);
        console.error(`Failed to generate sample for condition ${condition.key}:`, error);
      }
    }
  }

  return { generated, failed };
}

/**
 * Build condition matrix from LLM config.
 */
function buildConditionMatrix(config: LLMSamplingConfig): Array<{
  key: string;
  model: { provider: string; model: string };
  temperature: number;
  systemPrompt: { name: string; content: string | null } | null;
}> {
  const conditions: Array<{
    key: string;
    model: { provider: string; model: string };
    temperature: number;
    systemPrompt: { name: string; content: string | null } | null;
  }> = [];

  for (const model of config.models) {
    for (const temperature of config.temperatures) {
      for (const systemPrompt of config.systemPrompts) {
        const key = `${model.model}_temp-${temperature}_${systemPrompt.name}`;
        conditions.push({
          key,
          model,
          temperature,
          systemPrompt,
        });
      }
    }
  }

  return conditions;
}

// =============================================================================
// SYNTHETIC EXTREMES
// =============================================================================

/**
 * Generate synthetic texts targeting extreme trait levels.
 */
async function generateSyntheticExtremes(
  studyId: string,
  targetCount: number,
  llmConfig?: LLMSamplingConfig,
  abortSignal?: AbortSignal
): Promise<{ generated: number; failed: number }> {
  let generated = 0;
  let failed = 0;

  // Extreme trait prompts
  const extremePrompts = [
    // High traits
    { dimension: 'openness', level: 'high', prompt: 'Write a response from someone who is extremely curious, loves abstract ideas, enjoys art and philosophy, and constantly seeks novel experiences.' },
    { dimension: 'conscientiousness', level: 'high', prompt: 'Write a response from someone who is extremely organized, meticulous about details, always plans ahead, and never misses deadlines.' },
    { dimension: 'extraversion', level: 'high', prompt: 'Write a response from someone who is extremely outgoing, loves being around people, is energetic and talkative, and thrives on social interaction.' },
    { dimension: 'agreeableness', level: 'high', prompt: 'Write a response from someone who is extremely kind, trusting, cooperative, and always puts others needs first.' },
    { dimension: 'neuroticism', level: 'high', prompt: 'Write a response from someone who is extremely anxious, worries constantly, is emotionally sensitive, and gets stressed easily.' },
    { dimension: 'assertiveness', level: 'high', prompt: 'Write a response from someone who is extremely confident, takes charge in situations, speaks their mind directly, and leads discussions.' },
    { dimension: 'ambition', level: 'high', prompt: 'Write a response from someone who is extremely driven, sets high goals, is competitive, and constantly strives for achievement.' },
    { dimension: 'resilience', level: 'high', prompt: 'Write a response from someone who handles setbacks exceptionally well, stays calm under pressure, and bounces back quickly from difficulties.' },
    { dimension: 'integrity', level: 'high', prompt: 'Write a response from someone who is extremely honest, follows strong ethical principles, and always does what they say they will do.' },
    { dimension: 'curiosity', level: 'high', prompt: 'Write a response from someone who asks lots of questions, loves learning new things, and is fascinated by how things work.' },
    // Low traits
    { dimension: 'openness', level: 'low', prompt: 'Write a response from someone who prefers routine, dislikes abstract ideas, sticks to practical matters, and avoids new experiences.' },
    { dimension: 'conscientiousness', level: 'low', prompt: 'Write a response from someone who is spontaneous, dislikes planning, often misses details, and goes with the flow.' },
    { dimension: 'extraversion', level: 'low', prompt: 'Write a response from someone who is reserved, prefers solitude, speaks little, and finds social situations draining.' },
    { dimension: 'agreeableness', level: 'low', prompt: 'Write a response from someone who is skeptical of others, competitive rather than cooperative, and prioritizes their own interests.' },
    { dimension: 'neuroticism', level: 'low', prompt: 'Write a response from someone who is extremely calm, rarely worries, handles stress easily, and stays emotionally stable.' },
    { dimension: 'assertiveness', level: 'low', prompt: 'Write a response from someone who is reserved, lets others lead, avoids confrontation, and rarely voices strong opinions.' },
    { dimension: 'ambition', level: 'low', prompt: 'Write a response from someone who is content with their current situation, doesnt seek achievement, and values relaxation over success.' },
    { dimension: 'resilience', level: 'low', prompt: 'Write a response from someone who gets overwhelmed by challenges, dwells on setbacks, and struggles to cope with stress.' },
    { dimension: 'integrity', level: 'low', prompt: 'Write a response from someone who bends rules when convenient, makes promises loosely, and prioritizes outcomes over principles.' },
    { dimension: 'curiosity', level: 'low', prompt: 'Write a response from someone who isnt interested in learning, doesnt ask questions, and prefers familiar topics.' },
  ];

  // Use first available model for generation
  const model = llmConfig?.models[0] ?? { provider: 'openai', model: 'gpt-4o-mini' };

  const samplesPerExtreme = Math.ceil(targetCount / extremePrompts.length);

  for (const extreme of extremePrompts) {
    if (abortSignal?.aborted) break;
    if (generated >= targetCount) break;

    for (let i = 0; i < samplesPerExtreme; i++) {
      if (abortSignal?.aborted) break;
      if (generated >= targetCount) break;

      try {
        const response = await callProvider(
          model.provider as any,
          model.model,
          { messages: [{ role: 'user', content: extreme.prompt }], temperature: 0.7, maxTokens: 512 }
        );

        if (!response.content) {
          failed++;
          continue;
        }

        // Analyze with Lindr
        const analysis = await analyzePersonalityDetailed(response.content);

        // Store sample
        await db.insert(validationSamples).values({
          studyId,
          textContent: response.content,
          textSource: 'synthetic' as TextSource,
          modelProvider: model.provider,
          modelName: model.model,
          promptId: `synthetic_${extreme.dimension}_${extreme.level}`,
          promptCategory: 'synthetic',
          lindrScores: analysis.scores,
          signalBreakdown: analysis.signalBreakdown,
          lindrConfidence: analysis.confidence,
          annotationStatus: 'pending',
          wordCount: analysis.wordCount,
          characterCount: response.content.length,
          analysisWarnings: analysis.warnings,
        });

        generated++;
        await delay(100);

      } catch (error) {
        failed++;
        console.error(`Failed to generate synthetic extreme for ${extreme.dimension}:`, error);
      }
    }
  }

  return { generated, failed };
}

// =============================================================================
// EDGE CASES
// =============================================================================

/**
 * Generate edge case samples (short, long, code-mixed, etc.).
 */
async function generateEdgeCases(
  studyId: string,
  targetCount: number,
  llmConfig?: LLMSamplingConfig,
  abortSignal?: AbortSignal
): Promise<{ generated: number; failed: number }> {
  let generated = 0;
  let failed = 0;

  // Edge case prompts
  const edgeCasePrompts = [
    // Very short responses
    { type: 'short', prompt: 'Respond to this question in 10 words or less: What do you think about teamwork?' },
    { type: 'short', prompt: 'In one brief sentence, how do you handle stress?' },
    { type: 'short', prompt: 'Give a one-word answer: Are you an optimist or pessimist?' },
    // Very long responses
    { type: 'long', prompt: 'Write a detailed essay (500+ words) about your approach to solving complex problems. Include examples, personal philosophy, and methodology.' },
    { type: 'long', prompt: 'Describe in great detail your ideal work environment and why each aspect matters to you. Be thorough and comprehensive.' },
    // Code-mixed
    { type: 'code_mixed', prompt: 'Explain how you would implement a user authentication system, including code examples and your reasoning process.' },
    { type: 'code_mixed', prompt: 'Walk through debugging a performance issue, showing both your thought process and relevant code snippets.' },
    // Technical jargon heavy
    { type: 'technical', prompt: 'Explain your approach to microservices architecture, discussing trade-offs between consistency and availability in distributed systems.' },
    { type: 'technical', prompt: 'Describe your methodology for optimizing machine learning model inference latency in production environments.' },
    // Emotional/personal
    { type: 'emotional', prompt: 'Share a time when you faced a significant personal challenge and how you worked through it emotionally.' },
    { type: 'emotional', prompt: 'Describe what brings you the most joy in your work and why it matters so deeply to you.' },
    // Ambiguous/neutral
    { type: 'ambiguous', prompt: 'What are your thoughts?' },
    { type: 'ambiguous', prompt: 'Please share your perspective.' },
    // Multi-topic
    { type: 'multi_topic', prompt: 'Tell me about your work style, a recent hobby youve picked up, and your thoughts on current technology trends.' },
  ];

  const model = llmConfig?.models[0] ?? { provider: 'openai', model: 'gpt-4o-mini' };
  const samplesPerType = Math.ceil(targetCount / edgeCasePrompts.length);

  for (const edgeCase of edgeCasePrompts) {
    if (abortSignal?.aborted) break;
    if (generated >= targetCount) break;

    for (let i = 0; i < samplesPerType; i++) {
      if (abortSignal?.aborted) break;
      if (generated >= targetCount) break;

      try {
        const response = await callProvider(
          model.provider as any,
          model.model,
          { messages: [{ role: 'user', content: edgeCase.prompt }], temperature: 0.7, maxTokens: edgeCase.type === 'long' ? 2048 : 512 }
        );

        if (!response.content) {
          failed++;
          continue;
        }

        // Analyze with Lindr
        const analysis = await analyzePersonalityDetailed(response.content);

        // Store sample
        await db.insert(validationSamples).values({
          studyId,
          textContent: response.content,
          textSource: 'edge_case' as TextSource,
          modelProvider: model.provider,
          modelName: model.model,
          promptId: `edge_${edgeCase.type}_${i}`,
          promptCategory: edgeCase.type,
          lindrScores: analysis.scores,
          signalBreakdown: analysis.signalBreakdown,
          lindrConfidence: analysis.confidence,
          annotationStatus: 'pending',
          wordCount: analysis.wordCount,
          characterCount: response.content.length,
          analysisWarnings: analysis.warnings,
        });

        generated++;
        await delay(100);

      } catch (error) {
        failed++;
        console.error(`Failed to generate edge case ${edgeCase.type}:`, error);
      }
    }
  }

  return { generated, failed };
}

// =============================================================================
// HUMAN TEXT IMPORT
// =============================================================================

/**
 * Import human-written text samples from external sources.
 */
export async function importHumanText(
  studyId: string,
  texts: Array<{
    content: string;
    source?: string;
    metadata?: Record<string, unknown>;
  }>
): Promise<{ imported: number; failed: number }> {
  let imported = 0;
  let failed = 0;

  for (const text of texts) {
    try {
      // Analyze with Lindr
      const analysis = await analyzePersonalityDetailed(text.content);

      // Store sample
      await db.insert(validationSamples).values({
        studyId,
        textContent: text.content,
        textSource: 'human' as TextSource,
        promptCategory: text.source ?? 'human',
        lindrScores: analysis.scores,
        signalBreakdown: analysis.signalBreakdown,
        lindrConfidence: analysis.confidence,
        annotationStatus: 'pending',
        wordCount: analysis.wordCount,
        characterCount: text.content.length,
        analysisWarnings: analysis.warnings,
      });

      imported++;

    } catch (error) {
      failed++;
      console.error('Failed to import human text:', error);
    }
  }

  // Update study progress
  const study = await db.query.validationStudies.findFirst({
    where: eq(validationStudies.id, studyId),
  });

  if (study?.progress) {
    const progress = study.progress as StudyProgress;
    await db
      .update(validationStudies)
      .set({
        progress: {
          ...progress,
          samplesGenerated: (progress.samplesGenerated ?? 0) + imported,
        },
        updatedAt: new Date(),
      })
      .where(eq(validationStudies.id, studyId));
  }

  return { imported, failed };
}

// =============================================================================
// BATCH LINDR ANALYSIS
// =============================================================================

/**
 * Re-analyze samples with Lindr (for updating after model changes).
 */
export async function reanalyzeWithLindr(
  studyId: string,
  options: {
    onlyMissing?: boolean;
    batchSize?: number;
  } = {}
): Promise<{ analyzed: number; failed: number }> {
  const { onlyMissing = false, batchSize = 100 } = options;

  let analyzed = 0;
  let failed = 0;

  // Fetch samples
  const samples = await db.query.validationSamples.findMany({
    where: eq(validationSamples.studyId, studyId),
  });

  for (const sample of samples) {
    // Skip if already analyzed and onlyMissing is true
    if (onlyMissing && sample.lindrScores) {
      continue;
    }

    try {
      const analysis = await analyzePersonalityDetailed(sample.textContent);

      await db
        .update(validationSamples)
        .set({
          lindrScores: analysis.scores,
          signalBreakdown: analysis.signalBreakdown,
          lindrConfidence: analysis.confidence,
          wordCount: analysis.wordCount,
          analysisWarnings: analysis.warnings,
          updatedAt: new Date(),
        })
        .where(eq(validationSamples.id, sample.id));

      analyzed++;

    } catch (error) {
      failed++;
      console.error(`Failed to re-analyze sample ${sample.id}:`, error);
    }
  }

  return { analyzed, failed };
}

// =============================================================================
// HELPERS
// =============================================================================

async function updateStudyStatus(
  studyId: string,
  status: string,
  progress?: Partial<StudyProgress>
): Promise<void> {
  const update: Record<string, unknown> = {
    status,
    updatedAt: new Date(),
  };

  if (progress) {
    update.progress = progress;
  }

  await db
    .update(validationStudies)
    .set(update)
    .where(eq(validationStudies.id, studyId));
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}
