/**
 * API Keys Resource
 */

import type { LindrClient } from '../client';
import type { ApiKey, CreateApiKeyInput, CreateApiKeyResponse, PaginationParams } from '../types';

export class ApiKeysResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * List all API keys
   *
   * @param params - Pagination parameters
   * @returns Array of API keys (without full key values)
   *
   * @example
   * ```typescript
   * const keys = await lindr.apiKeys.list();
   * keys.forEach(k => console.log(`${k.name}: ${k.keyPrefix}...`));
   * ```
   */
  async list(params: PaginationParams = {}): Promise<ApiKey[]> {
    const response = await this.client.get<{ apiKeys: ApiKey[] }>('/v1/api-keys', {
      limit: params.limit,
      offset: params.offset,
    });
    return response.apiKeys;
  }

  /**
   * Create a new API key
   *
   * @param input - API key creation input
   * @returns Created API key with full key value (only shown once!)
   *
   * @example
   * ```typescript
   * const { apiKey, key } = await lindr.apiKeys.create({
   *   name: 'Production Gateway',
   *   scopes: ['gateway:write', 'analyze:write'],
   * });
   *
   * // IMPORTANT: Save this key securely - it's only shown once!
   * console.log(`Key: ${key}`);
   * ```
   */
  async create(input: CreateApiKeyInput): Promise<CreateApiKeyResponse> {
    return this.client.post<CreateApiKeyResponse>('/v1/api-keys', input);
  }

  /**
   * Revoke (delete) an API key
   *
   * @param id - API key ID
   */
  async revoke(id: string): Promise<void> {
    await this.client.delete(`/v1/api-keys/${id}`);
  }

  /**
   * Get API key by ID
   *
   * @param id - API key ID
   * @returns API key details (without full key value)
   */
  async get(id: string): Promise<ApiKey> {
    const response = await this.client.get<{ apiKey: ApiKey }>(`/v1/api-keys/${id}`);
    return response.apiKey;
  }
}
