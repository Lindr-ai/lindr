/**
 * Checkpoints Resource
 */

import type { LindrClient } from '../client';
import type {
  Checkpoint,
  CreateCheckpointInput,
  EvalRun,
  PaginationParams,
} from '../types';

export class CheckpointsResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * List all model checkpoints
   *
   * @param params - Pagination parameters
   * @returns Array of checkpoints
   *
   * @example
   * ```typescript
   * const checkpoints = await lindr.checkpoints.list();
   * checkpoints.forEach(c => console.log(`${c.name}: ${c.modelBase}`));
   * ```
   */
  async list(params: PaginationParams = {}): Promise<Checkpoint[]> {
    const response = await this.client.get<{ checkpoints: Checkpoint[] }>('/v1/checkpoints', {
      limit: params.limit,
      offset: params.offset,
    });
    return response.checkpoints;
  }

  /**
   * Get a checkpoint by ID
   *
   * @param id - Checkpoint ID
   * @returns Checkpoint with associated eval runs
   */
  async get(id: string): Promise<{ checkpoint: Checkpoint; evalRuns?: EvalRun[] }> {
    return this.client.get<{ checkpoint: Checkpoint; evalRuns?: EvalRun[] }>(
      `/v1/checkpoints/${id}`
    );
  }

  /**
   * Create a new model checkpoint
   *
   * @param input - Checkpoint creation input
   * @returns Created checkpoint
   *
   * @example
   * ```typescript
   * const checkpoint = await lindr.checkpoints.create({
   *   name: 'GPT-4 Support Bot v2',
   *   modelBase: 'gpt-4',
   *   trainingMethod: 'lora',
   *   trainingConfig: {
   *     epochs: 3,
   *     learningRate: 2e-5,
   *   },
   *   notes: 'Trained on customer support conversations',
   * });
   * ```
   */
  async create(input: CreateCheckpointInput): Promise<Checkpoint> {
    const response = await this.client.post<{ checkpoint: Checkpoint }>(
      '/v1/checkpoints',
      input
    );
    return response.checkpoint;
  }

  /**
   * Update a checkpoint
   *
   * @param id - Checkpoint ID
   * @param input - Update input
   * @returns Updated checkpoint
   */
  async update(
    id: string,
    input: Partial<Pick<Checkpoint, 'name' | 'notes' | 'trainingConfig'>>
  ): Promise<Checkpoint> {
    const response = await this.client.put<{ checkpoint: Checkpoint }>(
      `/v1/checkpoints/${id}`,
      input
    );
    return response.checkpoint;
  }

  /**
   * Delete a checkpoint
   *
   * @param id - Checkpoint ID
   */
  async delete(id: string): Promise<void> {
    await this.client.delete(`/v1/checkpoints/${id}`);
  }
}
