/**
 * Evaluations Resource
 */

import type { LindrClient } from '../client';
import type {
  EvalRun,
  EvalResult,
  CreateEvalInput,
  Comparison,
  CreateComparisonInput,
  PaginationParams,
} from '../types';

export class EvalsResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * List all evaluation runs
   *
   * @param params - Pagination and filter parameters
   * @returns Array of eval runs
   *
   * @example
   * ```typescript
   * const evals = await lindr.evals.list();
   * evals.forEach(e => console.log(`${e.name}: ${e.status}`));
   * ```
   */
  async list(
    params: PaginationParams & { personaId?: string; status?: string } = {}
  ): Promise<EvalRun[]> {
    const response = await this.client.get<{ evalRuns: EvalRun[] }>('/v1/evals', {
      limit: params.limit,
      offset: params.offset,
      personaId: params.personaId,
      status: params.status,
    });
    return response.evalRuns;
  }

  /**
   * Get an evaluation run by ID
   *
   * @param id - Eval run ID
   * @returns Eval run details with results
   */
  async get(id: string): Promise<{ evalRun: EvalRun; results?: EvalResult[] }> {
    return this.client.get<{ evalRun: EvalRun; results?: EvalResult[] }>(`/v1/evals/${id}`);
  }

  /**
   * Create a new evaluation run
   *
   * @param input - Eval creation input
   * @returns Created eval run
   *
   * @example
   * ```typescript
   * // With a dataset
   * const evalRun = await lindr.evals.create({
   *   name: 'GPT-4 Helpfulness Test',
   *   personaId: 'helpful-assistant',
   *   datasetId: 'customer-support-prompts',
   * });
   *
   * // With inline samples
   * const evalRun = await lindr.evals.create({
   *   name: 'Quick Test',
   *   personaId: 'helpful-assistant',
   *   samples: [
   *     { id: '1', content: 'Hello, how can I help?' },
   *     { id: '2', content: 'Sorry, I cannot assist with that.' },
   *   ],
   * });
   * ```
   */
  async create(input: CreateEvalInput): Promise<EvalRun> {
    const response = await this.client.post<{ evalRun: EvalRun }>('/v1/evals', input);
    return response.evalRun;
  }

  /**
   * Wait for an evaluation to complete
   *
   * @param id - Eval run ID
   * @param options - Polling options
   * @returns Completed eval run with results
   */
  async wait(
    id: string,
    options: { interval?: number; timeout?: number } = {}
  ): Promise<{ evalRun: EvalRun; results?: EvalResult[] }> {
    const interval = options.interval || 2000;
    const timeout = options.timeout || 600000; // 10 minutes default
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const result = await this.get(id);

      if (result.evalRun.status === 'completed' || result.evalRun.status === 'failed') {
        return result;
      }

      await new Promise((resolve) => setTimeout(resolve, interval));
    }

    throw new Error(`Eval run ${id} timed out after ${timeout}ms`);
  }

  /**
   * Create a comparison between two eval runs
   *
   * @param input - Comparison input
   * @returns Created comparison
   *
   * @example
   * ```typescript
   * const comparison = await lindr.evals.compare({
   *   name: 'GPT-4 vs GPT-4-turbo',
   *   baselineEvalId: 'eval-1',
   *   candidateEvalId: 'eval-2',
   * });
   * console.log(comparison.recommendation); // 'ship' | 'review' | 'reject'
   * ```
   */
  async compare(input: CreateComparisonInput): Promise<Comparison> {
    const response = await this.client.post<{ comparison: Comparison }>('/v1/comparisons', input);
    return response.comparison;
  }

  /**
   * Get a comparison by ID
   *
   * @param id - Comparison ID
   * @returns Comparison with summary
   */
  async getComparison(id: string): Promise<{
    comparison: Comparison;
    baselineRun: EvalRun;
    candidateRun: EvalRun;
    summary: {
      improvedDimensions: string[];
      regressedDimensions: string[];
      unchangedDimensions: string[];
    };
  }> {
    return this.client.get(`/v1/comparisons/${id}`);
  }

  /**
   * List all comparisons
   *
   * @param params - Pagination parameters
   * @returns Array of comparisons
   */
  async listComparisons(params: PaginationParams = {}): Promise<Comparison[]> {
    const response = await this.client.get<{ comparisons: Comparison[] }>('/v1/comparisons', {
      limit: params.limit,
      offset: params.offset,
    });
    return response.comparisons;
  }
}
