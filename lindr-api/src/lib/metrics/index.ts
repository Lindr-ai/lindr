/**
 * Prometheus metrics for observability.
 * Provides metrics for pipeline health, alert delivery, and system performance.
 */

import { Registry, Counter, Histogram, Gauge, collectDefaultMetrics } from 'prom-client';
import { getResilienceStatus } from '@/lib/resilience';

// Create a custom registry
export const metricsRegistry = new Registry();

// Collect default Node.js metrics (CPU, memory, event loop, GC)
collectDefaultMetrics({ register: metricsRegistry });

// ============================================================================
// Alert Delivery Metrics
// ============================================================================

export const alertsDeliveredTotal = new Counter({
  name: 'lindr_alerts_delivered_total',
  help: 'Total number of alerts delivered',
  labelNames: ['channel', 'status', 'severity'] as const,
  registers: [metricsRegistry],
});

export const alertDeliveryDuration = new Histogram({
  name: 'lindr_alert_delivery_duration_seconds',
  help: 'Alert delivery duration in seconds',
  labelNames: ['channel'] as const,
  buckets: [0.1, 0.5, 1, 2, 5, 10, 30],
  registers: [metricsRegistry],
});

export const alertsInQueue = new Gauge({
  name: 'lindr_alerts_pending',
  help: 'Number of alerts pending delivery',
  registers: [metricsRegistry],
});

// ============================================================================
// Session Analysis Metrics
// ============================================================================

export const sessionsAnalyzedTotal = new Counter({
  name: 'lindr_sessions_analyzed_total',
  help: 'Total number of sessions analyzed',
  labelNames: ['status'] as const,
  registers: [metricsRegistry],
});

export const sessionAnalysisDuration = new Histogram({
  name: 'lindr_session_analysis_duration_seconds',
  help: 'Session analysis duration in seconds',
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [metricsRegistry],
});

export const sessionsInQueue = new Gauge({
  name: 'lindr_sessions_pending',
  help: 'Number of sessions pending analysis',
  registers: [metricsRegistry],
});

export const driftAlertsCreated = new Counter({
  name: 'lindr_drift_alerts_created_total',
  help: 'Total number of drift alerts created',
  labelNames: ['severity'] as const,
  registers: [metricsRegistry],
});

// ============================================================================
// Circuit Breaker Metrics
// ============================================================================

export const circuitBreakerState = new Gauge({
  name: 'lindr_circuit_breaker_state',
  help: 'Circuit breaker state (0=closed, 1=half-open, 2=open)',
  labelNames: ['service'] as const,
  registers: [metricsRegistry],
});

export const circuitBreakerFailures = new Gauge({
  name: 'lindr_circuit_breaker_failures_total',
  help: 'Total failures tracked by circuit breaker',
  labelNames: ['service'] as const,
  registers: [metricsRegistry],
});

export const circuitBreakerRejects = new Gauge({
  name: 'lindr_circuit_breaker_rejects_total',
  help: 'Total requests rejected by circuit breaker (circuit open)',
  labelNames: ['service'] as const,
  registers: [metricsRegistry],
});

// ============================================================================
// Aggregation Metrics
// ============================================================================

export const aggregationDuration = new Histogram({
  name: 'lindr_aggregation_duration_seconds',
  help: 'Daily aggregation duration in seconds',
  labelNames: ['type'] as const,
  buckets: [1, 5, 10, 30, 60, 120, 300, 600],
  registers: [metricsRegistry],
});

export const aggregationOrgsProcessed = new Counter({
  name: 'lindr_aggregation_orgs_processed_total',
  help: 'Total organizations processed in aggregation',
  labelNames: ['status'] as const,
  registers: [metricsRegistry],
});

// ============================================================================
// Gateway Metrics
// ============================================================================

export const gatewayRequestsTotal = new Counter({
  name: 'lindr_gateway_requests_total',
  help: 'Total requests processed by the gateway',
  labelNames: ['provider', 'status'] as const,
  registers: [metricsRegistry],
});

export const gatewayLatency = new Histogram({
  name: 'lindr_gateway_latency_seconds',
  help: 'Gateway request latency in seconds',
  labelNames: ['provider'] as const,
  buckets: [0.1, 0.25, 0.5, 1, 2, 5, 10, 30],
  registers: [metricsRegistry],
});

// ============================================================================
// Billing & Subscription Metrics
// ============================================================================

export const subscriptionsTotal = new Gauge({
  name: 'lindr_subscriptions_total',
  help: 'Total active subscriptions by plan',
  labelNames: ['plan', 'status'] as const,
  registers: [metricsRegistry],
});

export const subscriptionEventsTotal = new Counter({
  name: 'lindr_subscription_events_total',
  help: 'Total subscription lifecycle events',
  labelNames: ['event', 'plan'] as const,
  registers: [metricsRegistry],
});

// ============================================================================
// Eval Run Metrics
// ============================================================================

export const evalRunsTotal = new Counter({
  name: 'lindr_eval_runs_total',
  help: 'Total eval runs by status',
  labelNames: ['status'] as const,
  registers: [metricsRegistry],
});

export const evalRunDuration = new Histogram({
  name: 'lindr_eval_run_duration_seconds',
  help: 'Eval run duration in seconds',
  labelNames: ['status'] as const,
  buckets: [1, 5, 10, 30, 60, 120, 300, 600],
  registers: [metricsRegistry],
});

// ============================================================================
// Rate Limit Metrics
// ============================================================================

export const rateLimitExceededTotal = new Counter({
  name: 'lindr_rate_limit_exceeded_total',
  help: 'Total rate limit exceeded events by plan',
  labelNames: ['plan'] as const,
  registers: [metricsRegistry],
});

export const rateLimitChecksTotal = new Counter({
  name: 'lindr_rate_limit_checks_total',
  help: 'Total rate limit checks by result',
  labelNames: ['result'] as const, // 'allowed' or 'exceeded'
  registers: [metricsRegistry],
});

// ============================================================================
// API Request Metrics (aligned with prometheus-alerts.yml)
// ============================================================================

export const httpRequestsTotal = new Counter({
  name: 'lindr_http_requests_total',
  help: 'Total HTTP requests by endpoint, method, and status code',
  labelNames: ['endpoint', 'method', 'status'] as const,
  registers: [metricsRegistry],
});

export const httpRequestDuration = new Histogram({
  name: 'lindr_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['endpoint', 'method'] as const,
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5],
  registers: [metricsRegistry],
});

// Active organizations gauge for monitoring
export const activeOrganizations = new Gauge({
  name: 'lindr_active_organizations',
  help: 'Number of active organizations',
  registers: [metricsRegistry],
});

// Billing events counter (aligned with alerts)
export const billingEventsTotal = new Counter({
  name: 'lindr_billing_events_total',
  help: 'Total billing events by type',
  labelNames: ['event'] as const,
  registers: [metricsRegistry],
});

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Update circuit breaker metrics from the registry.
 */
export function updateCircuitBreakerMetrics(): void {
  const status = getResilienceStatus();

  for (const [service, info] of Object.entries(status)) {
    // Map state to numeric value
    const stateValue = info.state === 'closed' ? 0 : info.state === 'half-open' ? 1 : 2;
    circuitBreakerState.set({ service }, stateValue);
    circuitBreakerFailures.set({ service }, info.stats.failures);
    circuitBreakerRejects.set({ service }, info.stats.rejects);
  }
}

/**
 * Record alert delivery metrics.
 */
export function recordAlertDelivery(
  channel: 'email' | 'slack' | 'webhook',
  success: boolean,
  severity: string,
  durationMs: number
): void {
  alertsDeliveredTotal.inc({
    channel,
    status: success ? 'success' : 'failure',
    severity,
  });
  alertDeliveryDuration.observe({ channel }, durationMs / 1000);
}

/**
 * Record session analysis metrics.
 */
export function recordSessionAnalysis(
  status: 'success' | 'skipped' | 'error',
  durationMs: number,
  alertCreated: boolean,
  severity?: string
): void {
  sessionsAnalyzedTotal.inc({ status });
  sessionAnalysisDuration.observe(durationMs / 1000);

  if (alertCreated && severity) {
    driftAlertsCreated.inc({ severity });
  }
}

/**
 * Record rate limit check result.
 */
export function recordRateLimitCheck(result: 'allowed' | 'exceeded', plan?: string): void {
  rateLimitChecksTotal.inc({ result });
  if (result === 'exceeded' && plan) {
    rateLimitExceededTotal.inc({ plan });
  }
}

/**
 * Record eval run completion.
 */
export function recordEvalRun(
  status: 'completed' | 'failed' | 'pending' | 'running',
  durationMs?: number
): void {
  evalRunsTotal.inc({ status });
  if (durationMs !== undefined && (status === 'completed' || status === 'failed')) {
    evalRunDuration.observe({ status }, durationMs / 1000);
  }
}

/**
 * Record subscription event.
 */
export function recordSubscriptionEvent(
  event: 'created' | 'updated' | 'canceled' | 'reactivated',
  plan: string
): void {
  subscriptionEventsTotal.inc({ event, plan });
}

/**
 * Update subscription gauge (call periodically or on subscription changes).
 */
export function updateSubscriptionGauge(
  plan: string,
  status: string,
  count: number
): void {
  subscriptionsTotal.set({ plan, status }, count);
}

/**
 * Record HTTP request (aligned with prometheus-alerts.yml).
 * Uses actual HTTP status codes for alert compatibility.
 */
export function recordHttpRequest(
  endpoint: string,
  method: string,
  status: number,
  durationMs: number
): void {
  // Record with actual HTTP status code (as string) for alert compatibility
  httpRequestsTotal.inc({ endpoint, method, status: String(status) });
  httpRequestDuration.observe({ endpoint, method }, durationMs / 1000);
}

/**
 * Record billing event (payment_failed, payment_succeeded, etc.)
 */
export function recordBillingEvent(event: string): void {
  billingEventsTotal.inc({ event });
}

/**
 * Update active organizations count.
 */
export function updateActiveOrganizations(count: number): void {
  activeOrganizations.set(count);
}

/**
 * Get all metrics as Prometheus text format.
 */
export async function getMetrics(): Promise<string> {
  // Update circuit breaker metrics before returning
  updateCircuitBreakerMetrics();

  return metricsRegistry.metrics();
}

/**
 * Get metrics content type header.
 */
export function getMetricsContentType(): string {
  return metricsRegistry.contentType;
}
