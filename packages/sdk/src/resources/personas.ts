/**
 * Personas Resource
 */

import type { LindrClient } from '../client';
import type {
  Persona,
  CreatePersonaInput,
  UpdatePersonaInput,
  PaginationParams,
  AnalysisResult,
} from '../types';

export class PersonasResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * List all personas
   *
   * @param params - Pagination parameters
   * @returns Array of personas
   *
   * @example
   * ```typescript
   * const personas = await lindr.personas.list();
   * personas.forEach(p => console.log(p.name));
   * ```
   */
  async list(params: PaginationParams = {}): Promise<Persona[]> {
    const response = await this.client.get<{ personas: Persona[] }>('/v1/personas', {
      limit: params.limit,
      offset: params.offset,
    });
    return response.personas;
  }

  /**
   * Get a persona by ID
   *
   * @param id - Persona ID
   * @returns Persona details
   */
  async get(id: string): Promise<Persona> {
    const response = await this.client.get<{ persona: Persona }>(`/v1/personas/${id}`);
    return response.persona;
  }

  /**
   * Create a new persona
   *
   * @param input - Persona creation input
   * @returns Created persona
   *
   * @example
   * ```typescript
   * const persona = await lindr.personas.create({
   *   name: 'Helpful Assistant',
   *   targetScores: {
   *     openness: 0.8,
   *     conscientiousness: 0.9,
   *     extraversion: 0.7,
   *     agreeableness: 0.9,
   *     neuroticism: 0.2,
   *     assertiveness: 0.6,
   *     ambition: 0.7,
   *     resilience: 0.8,
   *     integrity: 0.95,
   *     curiosity: 0.8,
   *   },
   *   tolerances: {
   *     agreeableness: 0.1,
   *     integrity: 0.05,
   *   }
   * });
   * ```
   */
  async create(input: CreatePersonaInput): Promise<Persona> {
    const response = await this.client.post<{ persona: Persona }>('/v1/personas', input);
    return response.persona;
  }

  /**
   * Update a persona
   *
   * @param id - Persona ID
   * @param input - Update input
   * @returns Updated persona
   */
  async update(id: string, input: UpdatePersonaInput): Promise<Persona> {
    const response = await this.client.put<{ persona: Persona }>(`/v1/personas/${id}`, input);
    return response.persona;
  }

  /**
   * Delete a persona
   *
   * @param id - Persona ID
   */
  async delete(id: string): Promise<void> {
    await this.client.delete(`/v1/personas/${id}`);
  }

  /**
   * Test text against a persona (sandbox mode)
   *
   * @param personaId - Persona ID to test against
   * @param text - Text to analyze
   * @returns Analysis result with drift from persona
   *
   * @example
   * ```typescript
   * const result = await lindr.personas.sandbox('persona-id', 'Hello!');
   * console.log(result.drift); // How far from target persona
   * ```
   */
  async sandbox(personaId: string, text: string): Promise<AnalysisResult> {
    const response = await this.client.post<{ analysis: AnalysisResult }>(
      `/v1/personas/${personaId}/sandbox`,
      { text }
    );
    return response.analysis;
  }

  /**
   * Get persona templates
   *
   * @returns Array of pre-built persona templates
   */
  async templates(): Promise<Array<Omit<Persona, 'id' | 'orgId' | 'createdAt' | 'updatedAt'>>> {
    const response = await this.client.get<{
      templates: Array<Omit<Persona, 'id' | 'orgId' | 'createdAt' | 'updatedAt'>>;
    }>('/v1/personas/templates');
    return response.templates;
  }
}
