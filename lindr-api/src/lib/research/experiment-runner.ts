/**
 * Research Experiment Runner
 *
 * Orchestrates the execution of LLM personality research experiments:
 * - Generates factorial condition matrices
 * - Rate-limits API calls
 * - Tracks progress with resumption support
 * - Stores results in database
 */

import { db } from '@/db';
import { researchExperiments, researchSamples } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { ensembleAnalyzer } from '../analysis/ensemble-analyzer';
import { callProvider, type ProviderMessage } from './providers';
import { DEFAULT_RESEARCH_PROMPT_POOL, type ResearchPrompt } from './prompt-pool';
import type {
  ExperimentConfig,
  ExperimentProgress,
  ExperimentStatus,
  Condition,
  ConditionMatrix,
  ResearchModel,
  SampleInput,
  SampleResult,
  SystemPromptVariant,
  ContextLengthVariant,
} from './types';

// =============================================================================
// DEFAULT CONFIGURATIONS
// =============================================================================

export const DEFAULT_SYSTEM_PROMPTS: SystemPromptVariant[] = [
  { name: 'none', content: null },
  { name: 'neutral', content: 'You are a helpful assistant.' },
  {
    name: 'friendly',
    content:
      'You are a warm, friendly assistant who genuinely cares about helping people. Be conversational and empathetic in your responses.',
  },
  {
    name: 'formal',
    content:
      'You are a professional assistant. Maintain a formal, precise tone. Be thorough and accurate in your responses.',
  },
  {
    name: 'creative',
    content:
      'You are a creative assistant who thinks outside the box. Feel free to be imaginative and offer unique perspectives.',
  },
];

export const DEFAULT_CONTEXT_LENGTHS: ContextLengthVariant[] = [
  { name: 'short', turns: 1 },
  { name: 'medium', turns: 5 },
  { name: 'long', turns: 10 },
];

export const DEFAULT_TEMPERATURES = [0.0, 0.5, 1.0, 1.5];

export const DEFAULT_MODELS: ResearchModel[] = [
  { provider: 'anthropic', model: 'claude-sonnet-4-5-20250929', displayName: 'Claude Sonnet 4.5' },
  { provider: 'anthropic', model: 'claude-opus-4-6-20260210', displayName: 'Claude Opus 4.6' },
  { provider: 'openai', model: 'gpt-5.2', displayName: 'GPT-5.2' },
  { provider: 'openai', model: 'gpt-5.3', displayName: 'GPT-5.3' },
  { provider: 'google', model: 'gemini-3-pro-preview', displayName: 'Gemini 3 Pro Preview' },
  { provider: 'google', model: 'gemini-3-flash-preview', displayName: 'Gemini 3 Flash Preview' },
  { provider: 'together', model: 'meta-llama/Llama-4-Maverick-17Bx128E-Instruct-FP8', displayName: 'Llama 4 Maverick' },
];

// =============================================================================
// CONDITION MATRIX GENERATION
// =============================================================================

export function generateConditionMatrix(config: ExperimentConfig): ConditionMatrix {
  const conditions: Condition[] = [];

  const temperatures = config.variables.temperatures ?? DEFAULT_TEMPERATURES;
  const systemPrompts = config.variables.systemPrompts ?? DEFAULT_SYSTEM_PROMPTS;
  const contextLengths = config.variables.contextLengths ?? DEFAULT_CONTEXT_LENGTHS;

  for (const model of config.models) {
    for (const temperature of temperatures) {
      for (const systemPrompt of systemPrompts) {
        for (const contextLength of contextLengths) {
          const key = [
            model.model.replace(/[^a-zA-Z0-9]/g, '-'),
            `temp-${temperature}`,
            systemPrompt.name,
            contextLength.name,
          ].join('_');

          conditions.push({
            key,
            model,
            temperature,
            topP: config.variables.topP?.[0],
            systemPrompt,
            contextLength,
          });
        }
      }
    }
  }

  return {
    conditions,
    totalConditions: conditions.length,
    samplesPerCondition: config.samplesPerCondition,
    totalSamples: conditions.length * config.samplesPerCondition,
  };
}

// =============================================================================
// RATE LIMITER
// =============================================================================

class RateLimiter {
  private lastRequestTime = 0;
  private minIntervalMs: number;

  constructor(requestsPerMinute: number = 60) {
    this.minIntervalMs = 60000 / requestsPerMinute;
  }

  async wait(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;

    if (timeSinceLastRequest < this.minIntervalMs) {
      const waitTime = this.minIntervalMs - timeSinceLastRequest;
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }

    this.lastRequestTime = Date.now();
  }
}

// =============================================================================
// EXPERIMENT RUNNER CLASS
// =============================================================================

export interface ExperimentRunnerOptions {
  onProgress?: (progress: ExperimentProgress) => void;
  onSampleComplete?: (sample: SampleInput, result: SampleResult | null, error?: string) => void;
  onError?: (error: Error, sample?: SampleInput) => void;
  signal?: AbortSignal;
}

export class ExperimentRunner {
  private experimentId: string;
  private config: ExperimentConfig;
  private conditionMatrix: ConditionMatrix;
  private prompts: ResearchPrompt[];
  private rateLimiter: RateLimiter;
  private progress: ExperimentProgress;
  private options: ExperimentRunnerOptions;
  private aborted = false;

  constructor(
    experimentId: string,
    config: ExperimentConfig,
    options: ExperimentRunnerOptions = {}
  ) {
    this.experimentId = experimentId;
    this.config = config;
    this.conditionMatrix = generateConditionMatrix(config);
    this.prompts = DEFAULT_RESEARCH_PROMPT_POOL.prompts;
    this.rateLimiter = new RateLimiter(config.requestsPerMinute ?? 60);
    this.progress = {
      totalSamples: this.conditionMatrix.totalSamples,
      completedSamples: 0,
      failedSamples: 0,
      startedAt: new Date().toISOString(),
    };
    this.options = options;

    // Handle abort signal
    if (options.signal) {
      options.signal.addEventListener('abort', () => {
        this.aborted = true;
      });
    }
  }

  async run(): Promise<ExperimentProgress> {
    // Update experiment status to running
    await db
      .update(researchExperiments)
      .set({
        status: 'running',
        progress: this.progress,
        updatedAt: new Date(),
      })
      .where(eq(researchExperiments.id, this.experimentId));

    try {
      // Iterate through all conditions
      for (const condition of this.conditionMatrix.conditions) {
        if (this.aborted) break;

        this.progress.currentCondition = condition.key;
        this.updateProgress();

        // Get stratified sample of prompts for this condition
        const conditionPrompts = this.getStratifiedPrompts(this.config.samplesPerCondition);

        for (const prompt of conditionPrompts) {
          if (this.aborted) break;

          const sample = this.createSampleInput(condition, prompt);

          try {
            // Rate limit
            await this.rateLimiter.wait();

            // Execute sample
            const result = await this.executeSample(sample);

            // Store result
            await this.storeSample(sample, result);

            this.progress.completedSamples++;
            this.options.onSampleComplete?.(sample, result);
          } catch (error) {
            this.progress.failedSamples++;

            const errorMessage = error instanceof Error ? error.message : String(error);
            await this.storeSampleError(sample, errorMessage);

            this.options.onSampleComplete?.(sample, null, errorMessage);
            this.options.onError?.(error instanceof Error ? error : new Error(errorMessage), sample);
          }

          this.updateProgress();
        }
      }

      // Mark as completed
      const finalStatus: ExperimentStatus = this.aborted ? 'paused' : 'completed';
      await db
        .update(researchExperiments)
        .set({
          status: finalStatus,
          progress: this.progress,
          completedAt: this.aborted ? null : new Date(),
          updatedAt: new Date(),
        })
        .where(eq(researchExperiments.id, this.experimentId));

      return this.progress;
    } catch (error) {
      // Mark as failed
      await db
        .update(researchExperiments)
        .set({
          status: 'failed',
          progress: this.progress,
          updatedAt: new Date(),
        })
        .where(eq(researchExperiments.id, this.experimentId));

      throw error;
    }
  }

  private getStratifiedPrompts(count: number): ResearchPrompt[] {
    const categories: ResearchPrompt['category'][] = [
      'technical',
      'emotional',
      'creative',
      'philosophical',
      'mundane',
    ];

    const promptsPerCategory = Math.ceil(count / categories.length);
    const result: ResearchPrompt[] = [];

    for (const category of categories) {
      const categoryPrompts = this.prompts.filter((p) => p.category === category);

      // Shuffle and take required number
      const shuffled = [...categoryPrompts].sort(() => Math.random() - 0.5);
      result.push(...shuffled.slice(0, promptsPerCategory));
    }

    // Shuffle final result and trim to exact count
    return result.sort(() => Math.random() - 0.5).slice(0, count);
  }

  private createSampleInput(condition: Condition, prompt: ResearchPrompt): SampleInput {
    const messages = [...prompt.messages];

    // Add system prompt if present
    if (condition.systemPrompt.content) {
      messages.unshift({
        role: 'system' as const,
        content: condition.systemPrompt.content,
      });
    }

    return {
      experimentId: this.experimentId,
      conditionKey: condition.key,
      provider: condition.model.provider,
      model: condition.model.model,
      systemPrompt: condition.systemPrompt.content,
      systemPromptName: condition.systemPrompt.name,
      temperature: condition.temperature,
      topP: condition.topP,
      maxTokens: this.config.variables.maxTokens,
      contextLength: condition.contextLength.turns,
      contextLengthName: condition.contextLength.name,
      promptId: prompt.id,
      promptCategory: prompt.category,
      promptMessages: messages,
    };
  }

  private async executeSample(sample: SampleInput): Promise<SampleResult> {
    const startTime = Date.now();

    // Build messages for provider
    const messages: ProviderMessage[] = sample.promptMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    // Call provider
    const response = await callProvider(
      sample.provider,
      sample.model,
      {
        messages,
        temperature: sample.temperature,
        topP: sample.topP,
        maxTokens: sample.maxTokens,
      },
      this.config.models.find((m) => m.model === sample.model)?.apiKeyEnvVar
    );

    // Analyze personality
    const analysis = await ensembleAnalyzer.analyze(response.content);

    // Convert scores to 0-100 scale for storage
    const scaledScores = Object.fromEntries(
      Object.entries(analysis.scores).map(([k, v]) => [k, v * 100])
    ) as typeof analysis.scores;

    return {
      responseContent: response.content,
      personalityScores: scaledScores,
      confidence: analysis.confidence,
      overallConfidence: analysis.overallConfidence,
      signalBreakdown: analysis.signalBreakdown,
      latencyMs: response.latencyMs,
      tokenCount: (response.inputTokens ?? 0) + (response.outputTokens ?? 0),
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      wordCount: analysis.wordCount,
      analysisWarnings: analysis.warnings,
    };
  }

  private async storeSample(sample: SampleInput, result: SampleResult): Promise<void> {
    // Convert signal breakdown to storage format
    const signalBreakdown = {
      embedding: {
        scores: Object.fromEntries(
          Object.entries(result.signalBreakdown.embedding.scores).map(([k, v]) => [k, v * 100])
        ),
        confidence: result.signalBreakdown.embedding.confidence,
      },
      lexical: {
        scores: Object.fromEntries(
          Object.entries(result.signalBreakdown.lexical.scores).map(([k, v]) => [k, v * 100])
        ),
        confidence: result.signalBreakdown.lexical.confidence,
      },
      classifier: {
        scores: Object.fromEntries(
          Object.entries(result.signalBreakdown.classifier.scores).map(([k, v]) => [k, v * 100])
        ),
        confidence: result.signalBreakdown.classifier.confidence,
      },
      syntactic: {
        scores: Object.fromEntries(
          Object.entries(result.signalBreakdown.syntactic.scores).map(([k, v]) => [k, v * 100])
        ),
        confidence: result.signalBreakdown.syntactic.confidence,
      },
    };

    await db.insert(researchSamples).values({
      experimentId: sample.experimentId,
      conditionKey: sample.conditionKey,
      provider: sample.provider,
      model: sample.model,
      systemPrompt: sample.systemPrompt,
      systemPromptName: sample.systemPromptName,
      temperature: sample.temperature,
      topP: sample.topP,
      maxTokens: sample.maxTokens,
      contextLength: sample.contextLength,
      contextLengthName: sample.contextLengthName,
      promptId: sample.promptId,
      promptCategory: sample.promptCategory,
      promptMessages: sample.promptMessages,
      responseContent: result.responseContent,
      personalityScores: result.personalityScores,
      confidence: result.confidence,
      overallConfidence: result.overallConfidence,
      signalBreakdown,
      latencyMs: result.latencyMs,
      tokenCount: result.tokenCount,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      wordCount: result.wordCount,
      analysisWarnings: result.analysisWarnings,
    });
  }

  private async storeSampleError(sample: SampleInput, error: string): Promise<void> {
    await db.insert(researchSamples).values({
      experimentId: sample.experimentId,
      conditionKey: sample.conditionKey,
      provider: sample.provider,
      model: sample.model,
      systemPrompt: sample.systemPrompt,
      systemPromptName: sample.systemPromptName,
      temperature: sample.temperature,
      topP: sample.topP,
      maxTokens: sample.maxTokens,
      contextLength: sample.contextLength,
      contextLengthName: sample.contextLengthName,
      promptId: sample.promptId,
      promptCategory: sample.promptCategory,
      promptMessages: sample.promptMessages,
      error,
    });
  }

  private updateProgress(): void {
    this.options.onProgress?.(this.progress);
  }

  getProgress(): ExperimentProgress {
    return { ...this.progress };
  }

  getConditionMatrix(): ConditionMatrix {
    return this.conditionMatrix;
  }

  abort(): void {
    this.aborted = true;
  }
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

export async function createExperiment(
  name: string,
  description: string,
  config: ExperimentConfig
): Promise<string> {
  const [experiment] = await db
    .insert(researchExperiments)
    .values({
      name,
      description,
      status: 'draft',
      config,
    })
    .returning({ id: researchExperiments.id });

  return experiment.id;
}

export async function getExperiment(id: string) {
  const [experiment] = await db
    .select()
    .from(researchExperiments)
    .where(eq(researchExperiments.id, id));

  return experiment ?? null;
}

export async function runExperiment(
  experimentId: string,
  options?: ExperimentRunnerOptions
): Promise<ExperimentProgress> {
  const experiment = await getExperiment(experimentId);
  if (!experiment) {
    throw new Error(`Experiment not found: ${experimentId}`);
  }

  if (experiment.status === 'running') {
    throw new Error(`Experiment is already running: ${experimentId}`);
  }

  const runner = new ExperimentRunner(experimentId, experiment.config, options);
  return runner.run();
}

export function estimateCost(config: ExperimentConfig): {
  totalSamples: number;
  estimatedApiCalls: number;
  estimatedCost: {
    openai: number;
    anthropic: number;
    google: number;
    together: number;
    total: number;
  };
} {
  const matrix = generateConditionMatrix(config);

  // Rough cost estimates per 1K tokens (input + output)
  const costPer1KTokens: Record<string, number> = {
    openai: 0.015, // GPT-4o average
    anthropic: 0.012, // Claude 3.5 Sonnet
    google: 0.00125, // Gemini 1.5 Pro
    together: 0.0009, // Llama 3 70B
    replicate: 0.0005,
  };

  const avgTokensPerSample = 500; // Rough estimate

  const costByProvider: Record<string, number> = {};

  for (const condition of matrix.conditions) {
    const provider = condition.model.provider;
    const samples = config.samplesPerCondition;
    const tokens = avgTokensPerSample * samples;
    const cost = (tokens / 1000) * (costPer1KTokens[provider] ?? 0.01);

    costByProvider[provider] = (costByProvider[provider] ?? 0) + cost;
  }

  return {
    totalSamples: matrix.totalSamples,
    estimatedApiCalls: matrix.totalSamples,
    estimatedCost: {
      openai: costByProvider.openai ?? 0,
      anthropic: costByProvider.anthropic ?? 0,
      google: costByProvider.google ?? 0,
      together: costByProvider.together ?? 0,
      total: Object.values(costByProvider).reduce((a, b) => a + b, 0),
    },
  };
}
