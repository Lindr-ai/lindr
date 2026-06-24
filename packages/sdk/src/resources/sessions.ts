/**
 * Sessions Resource
 */

import type { LindrClient } from '../client';
import type { Session, PaginationParams } from '../types';

export class SessionsResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * List all sessions
   *
   * @param params - Filter and pagination parameters
   * @returns Array of sessions
   *
   * @example
   * ```typescript
   * // Get flagged sessions
   * const sessions = await lindr.sessions.list({ flagged: true });
   * sessions.forEach(s => console.log(`${s.id}: drift=${s.drift}`));
   * ```
   */
  async list(
    params: PaginationParams & {
      monitorId?: string;
      flagged?: boolean;
    } = {}
  ): Promise<Session[]> {
    const response = await this.client.get<{ sessions: Session[] }>('/v1/sessions', {
      limit: params.limit,
      offset: params.offset,
      monitorId: params.monitorId,
      flagged: params.flagged,
    });
    return response.sessions;
  }

  /**
   * Get a session by ID
   *
   * @param id - Session ID
   * @returns Session details
   */
  async get(id: string): Promise<Session> {
    const response = await this.client.get<{ session: Session }>(`/v1/sessions/${id}`);
    return response.session;
  }

  /**
   * Get session statistics
   *
   * @param params - Filter parameters
   * @returns Session statistics
   */
  async stats(params: { monitorId?: string; days?: number } = {}): Promise<{
    totalSessions: number;
    avgDrift: number;
    flaggedCount: number;
    avgLatencyMs: number;
  }> {
    return this.client.get('/v1/sessions/stats', {
      monitorId: params.monitorId,
      days: params.days,
    });
  }
}
