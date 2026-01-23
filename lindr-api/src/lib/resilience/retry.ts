/**
 * Retry logic with exponential backoff and jitter.
 * Prevents retry storms and provides graceful degradation.
 */

import { backOff, type BackoffOptions } from 'exponential-backoff';

/**
 * Error that indicates a transient failure that should be retried.
 */
export class RetryableError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly retryAfter?: number
  ) {
    super(message);
    this.name = 'RetryableError';
  }

  /**
   * Create from a fetch Response object.
   */
  static fromResponse(response: Response, message?: string): RetryableError {
    const retryAfter = response.headers.get('Retry-After');
    return new RetryableError(
      message || `Request failed with status ${response.status}`,
      response.status,
      retryAfter ? parseInt(retryAfter, 10) : undefined
    );
  }
}

/**
 * Determines if an error is retryable.
 */
export function isRetryableError(error: unknown): boolean {
  // Explicit retryable error
  if (error instanceof RetryableError) {
    return true;
  }

  // Network errors
  if (error instanceof Error) {
    const networkErrors = [
      'ECONNREFUSED',
      'ECONNRESET',
      'ETIMEDOUT',
      'ENOTFOUND',
      'EAI_AGAIN',
      'EPIPE',
      'EHOSTUNREACH',
      'ENETUNREACH',
    ];
    const message = error.message.toLowerCase();
    if (networkErrors.some((code) => message.includes(code.toLowerCase()))) {
      return true;
    }
    // Fetch abort/timeout
    if (message.includes('aborted') || message.includes('timeout')) {
      return true;
    }
  }

  return false;
}

/**
 * Determines if an HTTP status code is retryable.
 */
export function isRetryableStatusCode(statusCode: number): boolean {
  // 429 Too Many Requests
  if (statusCode === 429) return true;
  // 5xx Server Errors (except 501 Not Implemented)
  if (statusCode >= 500 && statusCode !== 501) return true;
  // 408 Request Timeout
  if (statusCode === 408) return true;
  return false;
}

/**
 * Options for retry behavior.
 */
export interface RetryOptions {
  /** Maximum number of retry attempts (default: 5) */
  maxAttempts?: number;
  /** Initial delay in milliseconds (default: 1000) */
  startingDelay?: number;
  /** Maximum delay in milliseconds (default: 30000) */
  maxDelay?: number;
  /** Multiplier for exponential backoff (default: 2) */
  timeMultiple?: number;
  /** Add jitter to prevent thundering herd (default: true) */
  jitter?: boolean;
  /** Custom function to determine if error is retryable */
  shouldRetry?: (error: unknown, attemptNumber: number) => boolean;
  /** Callback for each retry attempt */
  onRetry?: (error: unknown, attemptNumber: number) => void;
}

const DEFAULT_OPTIONS: Required<Omit<RetryOptions, 'shouldRetry' | 'onRetry'>> = {
  maxAttempts: 5,
  startingDelay: 1000,
  maxDelay: 30000,
  timeMultiple: 2,
  jitter: true,
};

/**
 * Execute a function with retry logic and exponential backoff.
 *
 * @example
 * ```ts
 * const result = await withRetry(
 *   () => sendSlackWebhook(url, payload),
 *   { maxAttempts: 3, startingDelay: 500 }
 * );
 * ```
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const backoffOptions: BackoffOptions = {
    numOfAttempts: opts.maxAttempts,
    startingDelay: opts.startingDelay,
    maxDelay: opts.maxDelay,
    timeMultiple: opts.timeMultiple,
    jitter: opts.jitter ? 'full' : 'none',
    retry: (error: unknown, attemptNumber: number) => {
      // Custom retry logic if provided
      if (opts.shouldRetry) {
        const should = opts.shouldRetry(error, attemptNumber);
        if (!should) return false;
      } else {
        // Default: only retry retryable errors
        if (!isRetryableError(error)) {
          // Check if it's a RetryableError with non-retryable status
          if (error instanceof RetryableError && error.statusCode) {
            if (!isRetryableStatusCode(error.statusCode)) {
              return false;
            }
          } else if (error instanceof Error && !isRetryableError(error)) {
            return false;
          }
        }
      }

      // Call onRetry callback
      if (opts.onRetry) {
        opts.onRetry(error, attemptNumber);
      }

      return true;
    },
  };

  return backOff(fn, backoffOptions);
}

/**
 * Wrap a fetch call with retry logic.
 * Automatically handles HTTP status codes and throws RetryableError for retryable failures.
 *
 * @example
 * ```ts
 * const response = await fetchWithRetry('https://api.example.com/data', {
 *   method: 'POST',
 *   body: JSON.stringify(data),
 * });
 * ```
 */
export async function fetchWithRetry(
  url: string,
  init?: RequestInit,
  retryOptions?: RetryOptions
): Promise<Response> {
  return withRetry(async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      // Clear timeout
      clearTimeout(timeoutId);

      // Check if response indicates a retryable error
      if (!response.ok) {
        if (isRetryableStatusCode(response.status)) {
          throw RetryableError.fromResponse(response);
        }
        // Non-retryable error - throw but don't retry
        const text = await response.text().catch(() => 'No response body');
        throw new Error(`Request failed: ${response.status} - ${text}`);
      }

      return response;
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }, retryOptions);
}
