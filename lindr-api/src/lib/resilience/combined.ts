/**
 * Combined resilience patterns: Circuit Breaker + Retry.
 * Provides the full resilience stack for external service calls.
 */

import { withRetry, type RetryOptions, isRetryableError } from './retry';
import {
  CircuitBreakerRegistry,
  type CircuitBreakerOptions,
  CircuitOpenError,
} from './circuit-breaker';

/**
 * Combined resilience options.
 */
export interface ResilienceOptions {
  /** Name of the service (used for circuit breaker identification) */
  serviceName: string;
  /** Retry configuration */
  retry?: RetryOptions;
  /** Circuit breaker configuration */
  circuitBreaker?: CircuitBreakerOptions;
  /** Skip circuit breaker (useful for critical one-off requests) */
  skipCircuitBreaker?: boolean;
  /** Skip retry (useful when circuit breaker fallback handles failures) */
  skipRetry?: boolean;
}

/**
 * Execute a function with both circuit breaker and retry patterns.
 *
 * Order of operations:
 * 1. Check if circuit is open → fail fast if open
 * 2. Execute with retry logic
 * 3. Circuit breaker tracks success/failure
 *
 * @example
 * ```ts
 * const result = await withResilience(
 *   () => sendSlackWebhook(url, payload),
 *   {
 *     serviceName: 'slack',
 *     retry: { maxAttempts: 3 },
 *     circuitBreaker: { errorThresholdPercentage: 50 }
 *   }
 * );
 * ```
 */
export async function withResilience<T>(
  fn: () => Promise<T>,
  options: ResilienceOptions
): Promise<T> {
  const { serviceName, retry, circuitBreaker, skipCircuitBreaker, skipRetry } = options;

  // If skipping circuit breaker, just use retry
  if (skipCircuitBreaker) {
    return skipRetry ? fn() : withRetry(fn, retry);
  }

  // Get or create circuit breaker for this service
  const registry = CircuitBreakerRegistry.getInstance();

  // Wrap the function with retry logic
  const fnWithRetry = skipRetry
    ? fn
    : async () => {
        return withRetry(fn, {
          ...retry,
          // Don't retry if circuit breaker will handle it
          shouldRetry: (error, attemptNumber) => {
            // Don't retry circuit open errors
            if (error instanceof CircuitOpenError) {
              return false;
            }
            // Use custom shouldRetry if provided, otherwise default behavior
            if (retry?.shouldRetry) {
              return retry.shouldRetry(error, attemptNumber);
            }
            return isRetryableError(error);
          },
        });
      };

  // Get the circuit breaker
  const breaker = registry.getOrCreate(
    serviceName,
    fnWithRetry as (...args: unknown[]) => Promise<unknown>,
    circuitBreaker
  );

  try {
    const result = await breaker.fire();
    return result as T;
  } catch (error) {
    // Transform Opossum's error to our custom error if circuit is open
    if (error instanceof Error && error.message.includes('Breaker is open')) {
      throw new CircuitOpenError(serviceName);
    }
    throw error;
  }
}

/**
 * Create a resilient wrapper for a specific service.
 * Returns a function that can be called with the same signature as the original.
 *
 * @example
 * ```ts
 * const resilientSlackSend = createResilientService(
 *   sendSlackWebhook,
 *   {
 *     serviceName: 'slack',
 *     retry: { maxAttempts: 3 },
 *     circuitBreaker: { resetTimeout: 60000 }
 *   }
 * );
 *
 * // Use like the original function
 * await resilientSlackSend(url, payload);
 * ```
 */
export function createResilientService<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  options: Omit<ResilienceOptions, 'serviceName'> & { serviceName: string }
): (...args: TArgs) => Promise<TResult> {
  return async (...args: TArgs) => {
    return withResilience(() => fn(...args), options);
  };
}

/**
 * Decorator-style resilience for class methods.
 *
 * @example
 * ```ts
 * class AlertService {
 *   @Resilient({ serviceName: 'slack', retry: { maxAttempts: 3 } })
 *   async sendSlackAlert(url: string, payload: object) {
 *     // Implementation
 *   }
 * }
 * ```
 */
export function Resilient(options: ResilienceOptions) {
  return function (
    _target: unknown,
    _propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: unknown[]) {
      return withResilience(
        () => originalMethod.apply(this, args),
        options
      );
    };

    return descriptor;
  };
}

/**
 * Get the status of all circuit breakers.
 */
export function getResilienceStatus() {
  return CircuitBreakerRegistry.getInstance().getStatus();
}

/**
 * Reset a specific circuit breaker.
 */
export function resetCircuitBreaker(serviceName: string) {
  CircuitBreakerRegistry.getInstance().reset(serviceName);
}

/**
 * Reset all circuit breakers.
 */
export function resetAllCircuitBreakers() {
  CircuitBreakerRegistry.getInstance().resetAll();
}
