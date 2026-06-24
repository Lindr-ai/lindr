/**
 * Alerts Resource
 */

import type { LindrClient } from '../client';
import type { Alert, PaginationParams } from '../types';

export class AlertsResource {
  constructor(private readonly client: LindrClient) {}

  /**
   * List all alerts
   *
   * @param params - Filter and pagination parameters
   * @returns Array of alerts
   *
   * @example
   * ```typescript
   * // Get unacknowledged alerts
   * const alerts = await lindr.alerts.list({ acknowledged: false });
   * alerts.forEach(a => console.log(`${a.severity}: ${a.message}`));
   * ```
   */
  async list(
    params: PaginationParams & {
      monitorId?: string;
      acknowledged?: boolean;
      severity?: string;
    } = {}
  ): Promise<Alert[]> {
    const response = await this.client.get<{ alerts: Alert[] }>('/v1/alerts', {
      limit: params.limit,
      offset: params.offset,
      monitorId: params.monitorId,
      acknowledged: params.acknowledged,
      severity: params.severity,
    });
    return response.alerts;
  }

  /**
   * Get an alert by ID
   *
   * @param id - Alert ID
   * @returns Alert details
   */
  async get(id: string): Promise<Alert> {
    const response = await this.client.get<{ alert: Alert }>(`/v1/alerts/${id}`);
    return response.alert;
  }

  /**
   * Acknowledge an alert
   *
   * @param id - Alert ID
   * @returns Updated alert
   *
   * @example
   * ```typescript
   * await lindr.alerts.acknowledge('alert-123');
   * ```
   */
  async acknowledge(id: string): Promise<Alert> {
    const response = await this.client.post<{ alert: Alert }>(`/v1/alerts/${id}/acknowledge`);
    return response.alert;
  }

  /**
   * Acknowledge all alerts
   *
   * @param monitorId - Optional monitor ID to filter by
   * @returns Number of acknowledged alerts
   */
  async acknowledgeAll(monitorId?: string): Promise<{ count: number }> {
    return this.client.post<{ count: number }>('/v1/alerts/acknowledge-all', {
      monitorId,
    });
  }

  /**
   * Get alert count
   *
   * @param params - Filter parameters
   * @returns Alert counts by severity
   */
  async count(params: { monitorId?: string; acknowledged?: boolean } = {}): Promise<{
    total: number;
    bySeverity: Record<string, number>;
  }> {
    return this.client.get('/v1/alerts/count', {
      monitorId: params.monitorId,
      acknowledged: params.acknowledged,
    });
  }
}
