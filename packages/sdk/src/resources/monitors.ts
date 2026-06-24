/**
 * Monitors Resource
 */

import type { LindrClient } from '../client';
import type {
  Monitor,
  CreateMonitorInput,
  UpdateMonitorInput,
  Session,
  Alert,
  PaginationParams,
} from '../types';

export class MonitorsResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * List all monitors
   *
   * @param params - Pagination and filter parameters
   * @returns Array of monitors
   *
   * @example
   * ```typescript
   * const monitors = await lindr.monitors.list();
   * monitors.forEach(m => console.log(`${m.name}: ${m.status}`));
   * ```
   */
  async list(params: PaginationParams & { status?: string } = {}): Promise<Monitor[]> {
    const response = await this.client.get<{ monitors: Monitor[] }>('/v1/monitors', {
      limit: params.limit,
      offset: params.offset,
      status: params.status,
    });
    return response.monitors;
  }

  /**
   * Get a monitor by ID
   *
   * @param id - Monitor ID
   * @returns Monitor details
   */
  async get(id: string): Promise<Monitor> {
    const response = await this.client.get<{ monitor: Monitor }>(`/v1/monitors/${id}`);
    return response.monitor;
  }

  /**
   * Create a new monitor
   *
   * @param input - Monitor creation input
   * @returns Created monitor
   *
   * @example
   * ```typescript
   * const monitor = await lindr.monitors.create({
   *   name: 'Production Support Bot',
   *   personaId: 'helpful-assistant-persona-id',
   *   alertsEnabled: true,
   *   alertChannels: ['email', 'slack'],
   * });
   * ```
   */
  async create(input: CreateMonitorInput): Promise<Monitor> {
    const response = await this.client.post<{ monitor: Monitor }>('/v1/monitors', input);
    return response.monitor;
  }

  /**
   * Update a monitor
   *
   * @param id - Monitor ID
   * @param input - Update input
   * @returns Updated monitor
   */
  async update(id: string, input: UpdateMonitorInput): Promise<Monitor> {
    const response = await this.client.put<{ monitor: Monitor }>(`/v1/monitors/${id}`, input);
    return response.monitor;
  }

  /**
   * Delete a monitor
   *
   * @param id - Monitor ID
   */
  async delete(id: string): Promise<void> {
    await this.client.delete(`/v1/monitors/${id}`);
  }

  /**
   * Pause a monitor
   *
   * @param id - Monitor ID
   * @returns Updated monitor
   */
  async pause(id: string): Promise<Monitor> {
    return this.update(id, { status: 'paused' });
  }

  /**
   * Resume a paused monitor
   *
   * @param id - Monitor ID
   * @returns Updated monitor
   */
  async resume(id: string): Promise<Monitor> {
    return this.update(id, { status: 'active' });
  }

  /**
   * List sessions for a monitor
   *
   * @param monitorId - Monitor ID
   * @param params - Pagination parameters
   * @returns Array of sessions
   */
  async sessions(
    monitorId: string,
    params: PaginationParams = {}
  ): Promise<Session[]> {
    const response = await this.client.get<{ sessions: Session[] }>('/v1/sessions', {
      monitorId,
      limit: params.limit,
      offset: params.offset,
    });
    return response.sessions;
  }

  /**
   * List alerts for a monitor
   *
   * @param monitorId - Monitor ID
   * @param params - Filter parameters
   * @returns Array of alerts
   */
  async alerts(
    monitorId: string,
    params: PaginationParams & { acknowledged?: boolean } = {}
  ): Promise<Alert[]> {
    const response = await this.client.get<{ alerts: Alert[] }>('/v1/alerts', {
      monitorId,
      limit: params.limit,
      offset: params.offset,
      acknowledged: params.acknowledged,
    });
    return response.alerts;
  }
}
