/**
 * Analysis Resource
 */

import type { LindrClient } from '../client';
import type {
  AnalysisResult,
  AnalyzeOptions,
  BatchAnalysisResult,
} from '../types';

export class AnalyzeResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * Analyze text for personality traits
   *
   * @param text - The text to analyze
   * @param options - Analysis options
   * @returns Analysis result with personality scores
   *
   * @example
   * ```typescript
   * const result = await lindr.analyze('Hello! How can I help you today?');
   * console.log(result.scores.openness); // 0.72
   * ```
   */
  async analyze(text: string, options: AnalyzeOptions = {}): Promise<AnalysisResult> {
    // Use playground endpoint for instant analysis
    const response = await this.client.post<{ analysis: AnalysisResult }>('/v1/playground', {
      text,
      personaId: options.personaId,
      metadata: options.metadata,
    });
    return response.analysis;
  }

  /**
   * Queue text for async analysis (for high-volume use)
   *
   * @param text - The text to analyze
   * @param options - Analysis options
   * @returns Job ID for polling results
   */
  async queue(text: string, options: AnalyzeOptions = {}): Promise<{ id: string }> {
    return this.client.post<{ id: string }>('/v1/analyze', {
      text,
      personaId: options.personaId,
      monitorId: options.monitorId,
      metadata: options.metadata,
    });
  }

  /**
   * Get analysis result by ID
   *
   * @param id - Analysis job ID
   * @returns Analysis result
   */
  async get(id: string): Promise<AnalysisResult> {
    const response = await this.client.get<{ analysis: AnalysisResult }>(`/v1/analyze/${id}`);
    return response.analysis;
  }

  /**
   * Analyze multiple texts in a batch
   *
   * @param texts - Array of texts to analyze
   * @param options - Analysis options applied to all texts
   * @returns Batch result with all analyses
   *
   * @example
   * ```typescript
   * const batch = await lindr.analyze.batch([
   *   'Hello, how can I help?',
   *   'Sorry, I cannot do that.',
   *   'Great question! Let me explain...'
   * ]);
   * ```
   */
  async batch(
    texts: string[],
    options: AnalyzeOptions = {}
  ): Promise<BatchAnalysisResult> {
    return this.client.post<BatchAnalysisResult>('/v1/analyze/batch', {
      texts,
      personaId: options.personaId,
      metadata: options.metadata,
    });
  }

  /**
   * Get batch analysis status and results
   *
   * @param id - Batch job ID
   * @returns Batch status with results when complete
   */
  async getBatch(id: string): Promise<BatchAnalysisResult> {
    return this.client.get<BatchAnalysisResult>(`/v1/analyze/batch/${id}`);
  }

  /**
   * Poll for batch completion
   *
   * @param id - Batch job ID
   * @param options - Polling options
   * @returns Completed batch result
   */
  async waitForBatch(
    id: string,
    options: {
      interval?: number;
      timeout?: number;
    } = {}
  ): Promise<BatchAnalysisResult> {
    const interval = options.interval || 1000;
    const timeout = options.timeout || 300000; // 5 minutes default
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const batch = await this.getBatch(id);

      if (batch.status === 'completed' || batch.status === 'failed') {
        return batch;
      }

      await new Promise((resolve) => setTimeout(resolve, interval));
    }

    throw new Error(`Batch ${id} timed out after ${timeout}ms`);
  }
}
