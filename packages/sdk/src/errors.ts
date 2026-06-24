/**
 * Lindr SDK Errors
 */

export class LindrError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status?: number,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'LindrError';
  }
}

export class AuthenticationError extends LindrError {
  constructor(message = 'Invalid or missing API key') {
    super(message, 'AUTHENTICATION_ERROR', 401);
    this.name = 'AuthenticationError';
  }
}

export class RateLimitError extends LindrError {
  constructor(
    message = 'Rate limit exceeded',
    public readonly retryAfter?: number
  ) {
    super(message, 'RATE_LIMIT_ERROR', 429);
    this.name = 'RateLimitError';
  }
}

export class ValidationError extends LindrError {
  constructor(message: string, details?: Record<string, unknown>) {
    super(message, 'VALIDATION_ERROR', 400, details);
    this.name = 'ValidationError';
  }
}

export class NotFoundError extends LindrError {
  constructor(resource: string, id?: string) {
    const message = id ? `${resource} with ID '${id}' not found` : `${resource} not found`;
    super(message, 'NOT_FOUND_ERROR', 404);
    this.name = 'NotFoundError';
  }
}

export class ServerError extends LindrError {
  constructor(message = 'Internal server error') {
    super(message, 'SERVER_ERROR', 500);
    this.name = 'ServerError';
  }
}

export class TimeoutError extends LindrError {
  constructor(message = 'Request timed out') {
    super(message, 'TIMEOUT_ERROR');
    this.name = 'TimeoutError';
  }
}

export class NetworkError extends LindrError {
  constructor(message = 'Network error') {
    super(message, 'NETWORK_ERROR');
    this.name = 'NetworkError';
  }
}

/**
 * Parse error response from API
 */
export function parseErrorResponse(
  status: number,
  body: { error?: string; message?: string; details?: Record<string, unknown> } | string
): LindrError {
  const errorBody = typeof body === 'string' ? { error: body } : body;
  const message = errorBody.error || errorBody.message || 'Unknown error';

  switch (status) {
    case 400:
      return new ValidationError(message, errorBody.details);
    case 401:
      return new AuthenticationError(message);
    case 404:
      return new NotFoundError('Resource', undefined);
    case 429:
      return new RateLimitError(message);
    case 500:
    case 502:
    case 503:
    case 504:
      return new ServerError(message);
    default:
      return new LindrError(message, 'API_ERROR', status, errorBody.details);
  }
}
