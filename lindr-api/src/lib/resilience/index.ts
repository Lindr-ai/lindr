/**
 * Resilience utilities for production-grade external service calls.
 * Provides retry with exponential backoff, circuit breaker patterns,
 * and distributed locking for cron jobs.
 */

export {
  withRetry,
  fetchWithRetry,
  RetryableError,
  isRetryableError,
  isRetryableStatusCode,
  type RetryOptions,
} from './retry';

export {
  createCircuitBreaker,
  getCircuitBreaker,
  CircuitBreakerRegistry,
  CircuitOpenError,
  type CircuitBreakerOptions,
  type CircuitBreakerStatus,
} from './circuit-breaker';

export {
  withResilience,
  createResilientService,
  getResilienceStatus,
  resetCircuitBreaker,
  resetAllCircuitBreakers,
  Resilient,
  type ResilienceOptions,
} from './combined';

export {
  acquireLock,
  withLock,
  extendLock,
  isLocked,
  forceReleaseLock,
  getLockInfo,
  type LockResult,
  type LockOptions,
} from './distributed-lock';
