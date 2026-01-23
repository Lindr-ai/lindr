/**
 * Circuit breaker pattern implementation using Opossum.
 * Prevents cascading failures by failing fast when services are unavailable.
 */

import CircuitBreaker from 'opossum';

/**
 * Circuit breaker configuration options.
 */
export interface CircuitBreakerOptions {
  /** Time in ms before timing out a request (default: 10000) */
  timeout?: number;
  /** Percentage of failures to trigger open state (default: 50) */
  errorThresholdPercentage?: number;
  /** Time in ms before attempting to close the circuit (default: 30000) */
  resetTimeout?: number;
  /** Rolling window for error calculation in ms (default: 10000) */
  rollingCountTimeout?: number;
  /** Number of buckets in the rolling window (default: 10) */
  rollingCountBuckets?: number;
  /** Minimum requests before tripping circuit (default: 5) */
  volumeThreshold?: number;
  /** Fallback function when circuit is open */
  fallback?: (...args: unknown[]) => unknown;
}

const DEFAULT_OPTIONS: Required<Omit<CircuitBreakerOptions, 'fallback'>> = {
  timeout: 10000,
  errorThresholdPercentage: 50,
  resetTimeout: 30000,
  rollingCountTimeout: 10000,
  rollingCountBuckets: 10,
  volumeThreshold: 5,
};

/**
 * Registry of circuit breakers for different services.
 * Ensures we reuse circuit breakers across requests.
 */
export class CircuitBreakerRegistry {
  private static instance: CircuitBreakerRegistry;
  private breakers: Map<string, CircuitBreaker> = new Map();

  private constructor() {}

  static getInstance(): CircuitBreakerRegistry {
    if (!CircuitBreakerRegistry.instance) {
      CircuitBreakerRegistry.instance = new CircuitBreakerRegistry();
    }
    return CircuitBreakerRegistry.instance;
  }

  /**
   * Get or create a circuit breaker for a named service.
   */
  getOrCreate<T extends (...args: unknown[]) => Promise<unknown>>(
    name: string,
    fn: T,
    options: CircuitBreakerOptions = {}
  ): CircuitBreaker<unknown[], ReturnType<T> extends Promise<infer R> ? R : never> {
    if (this.breakers.has(name)) {
      return this.breakers.get(name)! as CircuitBreaker<unknown[], ReturnType<T> extends Promise<infer R> ? R : never>;
    }

    const opts = { ...DEFAULT_OPTIONS, ...options };
    const breaker = new CircuitBreaker(fn, {
      timeout: opts.timeout,
      errorThresholdPercentage: opts.errorThresholdPercentage,
      resetTimeout: opts.resetTimeout,
      rollingCountTimeout: opts.rollingCountTimeout,
      rollingCountBuckets: opts.rollingCountBuckets,
      volumeThreshold: opts.volumeThreshold,
    });

    // Add fallback if provided
    if (options.fallback) {
      breaker.fallback(options.fallback);
    }

    // Log state changes
    breaker.on('open', () => {
      console.warn(`[CircuitBreaker] ${name}: Circuit OPENED - failing fast`);
    });

    breaker.on('halfOpen', () => {
      console.info(`[CircuitBreaker] ${name}: Circuit HALF-OPEN - testing recovery`);
    });

    breaker.on('close', () => {
      console.info(`[CircuitBreaker] ${name}: Circuit CLOSED - service recovered`);
    });

    breaker.on('timeout', () => {
      console.warn(`[CircuitBreaker] ${name}: Request timed out`);
    });

    breaker.on('reject', () => {
      console.warn(`[CircuitBreaker] ${name}: Request rejected (circuit open)`);
    });

    this.breakers.set(name, breaker);
    return breaker as CircuitBreaker<unknown[], ReturnType<T> extends Promise<infer R> ? R : never>;
  }

  /**
   * Get circuit breaker status for all services.
   */
  getStatus(): Record<string, CircuitBreakerStatus> {
    const status: Record<string, CircuitBreakerStatus> = {};
    for (const [name, breaker] of this.breakers) {
      status[name] = {
        name,
        state: breaker.opened ? 'open' : breaker.halfOpen ? 'half-open' : 'closed',
        stats: {
          failures: breaker.stats.failures,
          successes: breaker.stats.successes,
          rejects: breaker.stats.rejects,
          timeouts: breaker.stats.timeouts,
          fallbacks: breaker.stats.fallbacks,
        },
      };
    }
    return status;
  }

  /**
   * Reset a specific circuit breaker.
   */
  reset(name: string): void {
    const breaker = this.breakers.get(name);
    if (breaker) {
      breaker.close();
    }
  }

  /**
   * Reset all circuit breakers.
   */
  resetAll(): void {
    for (const breaker of this.breakers.values()) {
      breaker.close();
    }
  }
}

export interface CircuitBreakerStatus {
  name: string;
  state: 'open' | 'half-open' | 'closed';
  stats: {
    failures: number;
    successes: number;
    rejects: number;
    timeouts: number;
    fallbacks: number;
  };
}

/**
 * Create a new circuit breaker for a function.
 * For services that should share state across calls, use CircuitBreakerRegistry.
 */
export function createCircuitBreaker<TArgs extends unknown[], TResult>(
  fn: (...args: TArgs) => Promise<TResult>,
  options: CircuitBreakerOptions = {}
): CircuitBreaker<TArgs, TResult> {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const breaker = new CircuitBreaker(fn, {
    timeout: opts.timeout,
    errorThresholdPercentage: opts.errorThresholdPercentage,
    resetTimeout: opts.resetTimeout,
    rollingCountTimeout: opts.rollingCountTimeout,
    rollingCountBuckets: opts.rollingCountBuckets,
    volumeThreshold: opts.volumeThreshold,
  });

  if (options.fallback) {
    breaker.fallback(options.fallback as (...args: TArgs) => TResult);
  }

  return breaker;
}

/**
 * Get a circuit breaker from the global registry.
 * Creates if it doesn't exist.
 */
export function getCircuitBreaker<T extends (...args: unknown[]) => Promise<unknown>>(
  name: string,
  fn: T,
  options?: CircuitBreakerOptions
): CircuitBreaker<unknown[], ReturnType<T> extends Promise<infer R> ? R : never> {
  return CircuitBreakerRegistry.getInstance().getOrCreate(name, fn, options);
}

/**
 * Custom error for circuit breaker open state.
 */
export class CircuitOpenError extends Error {
  constructor(serviceName: string) {
    super(`Circuit breaker is open for service: ${serviceName}`);
    this.name = 'CircuitOpenError';
  }
}
