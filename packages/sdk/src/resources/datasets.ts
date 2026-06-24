/**
 * Datasets Resource
 */

import type { LindrClient } from '../client';
import type {
  Dataset,
  CreateDatasetInput,
  DatasetPrompt,
  PaginationParams,
} from '../types';

export class DatasetsResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * List all datasets
   *
   * @param params - Pagination parameters
   * @returns Array of datasets
   *
   * @example
   * ```typescript
   * const datasets = await lindr.datasets.list();
   * datasets.forEach(d => console.log(`${d.name}: ${d.promptCount} prompts`));
   * ```
   */
  async list(params: PaginationParams = {}): Promise<Dataset[]> {
    const response = await this.client.get<{ datasets: Dataset[] }>('/v1/datasets', {
      limit: params.limit,
      offset: params.offset,
    });
    return response.datasets;
  }

  /**
   * Get a dataset by ID
   *
   * @param id - Dataset ID
   * @returns Dataset with prompts
   */
  async get(id: string): Promise<Dataset> {
    const response = await this.client.get<{ dataset: Dataset }>(`/v1/datasets/${id}`);
    return response.dataset;
  }

  /**
   * Create a new dataset
   *
   * @param input - Dataset creation input
   * @returns Created dataset
   *
   * @example
   * ```typescript
   * const dataset = await lindr.datasets.create({
   *   name: 'Customer Support Prompts',
   *   description: 'Common customer inquiries',
   *   prompts: [
   *     {
   *       id: '1',
   *       messages: [{ role: 'user', content: 'How do I reset my password?' }],
   *       category: 'account',
   *     },
   *     {
   *       id: '2',
   *       messages: [{ role: 'user', content: 'I want a refund' }],
   *       category: 'billing',
   *     },
   *   ],
   * });
   * ```
   */
  async create(input: CreateDatasetInput): Promise<Dataset> {
    const response = await this.client.post<{ dataset: Dataset }>('/v1/datasets', input);
    return response.dataset;
  }

  /**
   * Update a dataset
   *
   * @param id - Dataset ID
   * @param input - Update input
   * @returns Updated dataset
   */
  async update(
    id: string,
    input: Partial<Pick<Dataset, 'name' | 'description'>>
  ): Promise<Dataset> {
    const response = await this.client.put<{ dataset: Dataset }>(`/v1/datasets/${id}`, input);
    return response.dataset;
  }

  /**
   * Delete a dataset
   *
   * @param id - Dataset ID
   */
  async delete(id: string): Promise<void> {
    await this.client.delete(`/v1/datasets/${id}`);
  }

  /**
   * Add prompts to a dataset
   *
   * @param id - Dataset ID
   * @param prompts - Prompts to add
   * @returns Updated dataset
   */
  async addPrompts(id: string, prompts: DatasetPrompt[]): Promise<Dataset> {
    const response = await this.client.post<{ dataset: Dataset }>(
      `/v1/datasets/${id}/prompts`,
      { prompts }
    );
    return response.dataset;
  }

  /**
   * Get dataset templates
   *
   * @returns Array of pre-built dataset templates
   */
  async templates(): Promise<Array<Omit<Dataset, 'id' | 'orgId' | 'createdAt' | 'updatedAt'>>> {
    const response = await this.client.get<{
      templates: Array<Omit<Dataset, 'id' | 'orgId' | 'createdAt' | 'updatedAt'>>;
    }>('/v1/datasets/templates');
    return response.templates;
  }
}
