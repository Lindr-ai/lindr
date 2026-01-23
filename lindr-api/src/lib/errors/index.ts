/**
 * Lindr API error types.
 */

/**
 * Base error class for Lindr API errors.
 */
export class LindrAPIError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown;

  constructor(
    message: string,
    code: string,
    status: number = 500,
    details?: unknown
  ) {
    super(message);
    this.name = 'LindrAPIError';
    this.code = code;
    this.status = status;
    this.details = details;

    // Maintains proper stack trace for where error was thrown
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, LindrAPIError);
    }
  }

  toJSON() {
    const payload: { error: string; code: string; details?: unknown } = {
      error: this.message,
      code: this.code,
    };
    if (this.details !== undefined) {
      payload.details = this.details;
    }
    return payload;
  }
}

/**
 * Thrown when a plan limit is exceeded.
 */
export class PlanLimitError extends LindrAPIError {
  public readonly resource: string;
  public readonly limit: number;
  public readonly current: number;

  constructor(resource: string, limit: number, current: number) {
    super(
      `${resource} limit reached (${current}/${limit}). Upgrade your plan to add more.`,
      'PLAN_LIMIT_EXCEEDED',
      403,
      { resource, limit, current }
    );
    this.name = 'PlanLimitError';
    this.resource = resource;
    this.limit = limit;
    this.current = current;
  }
}

/**
 * Thrown when rate limit is exceeded.
 */
export class RateLimitError extends LindrAPIError {
  public readonly retryAfter: number;

  constructor(retryAfter: number) {
    super(
      'Rate limit exceeded. Please try again later.',
      'RATE_LIMIT_EXCEEDED',
      429,
      { retryAfter }
    );
    this.name = 'RateLimitError';
    this.retryAfter = retryAfter;
  }
}

/**
 * Thrown when a feature is not available on the current plan.
 */
export class FeatureNotAvailableError extends LindrAPIError {
  public readonly feature: string;
  public readonly requiredPlan: string;

  constructor(feature: string, requiredPlan: string = 'Team') {
    super(
      `${feature} requires ${requiredPlan} plan or higher.`,
      'FEATURE_NOT_AVAILABLE',
      403,
      { feature, requiredPlan }
    );
    this.name = 'FeatureNotAvailableError';
    this.feature = feature;
    this.requiredPlan = requiredPlan;
  }
}

/**
 * Thrown when request validation fails.
 */
export class ValidationError extends LindrAPIError {
  public readonly field?: string;

  constructor(message: string, field?: string, details?: unknown) {
    super(
      message,
      'VALIDATION_ERROR',
      400,
      details || (field ? { field } : undefined)
    );
    this.name = 'ValidationError';
    this.field = field;
  }
}

/**
 * Thrown when authentication fails.
 */
export class AuthenticationError extends LindrAPIError {
  constructor(message: string = 'Invalid or missing authentication') {
    super(message, 'AUTHENTICATION_ERROR', 401);
    this.name = 'AuthenticationError';
  }
}

/**
 * Thrown when authorization fails.
 */
export class AuthorizationError extends LindrAPIError {
  constructor(message: string = 'You do not have permission to perform this action') {
    super(message, 'AUTHORIZATION_ERROR', 403);
    this.name = 'AuthorizationError';
  }
}

/**
 * Thrown when a resource is not found.
 */
export class NotFoundError extends LindrAPIError {
  public readonly resourceType: string;
  public readonly resourceId?: string;

  constructor(resourceType: string, resourceId?: string) {
    const message = resourceId
      ? `${resourceType} with ID '${resourceId}' not found`
      : `${resourceType} not found`;
    super(message, 'NOT_FOUND', 404, { resourceType, resourceId });
    this.name = 'NotFoundError';
    this.resourceType = resourceType;
    this.resourceId = resourceId;
  }
}

/**
 * Thrown when there's a conflict (e.g., duplicate resource).
 */
export class ConflictError extends LindrAPIError {
  constructor(message: string, details?: unknown) {
    super(message, 'CONFLICT', 409, details);
    this.name = 'ConflictError';
  }
}

/**
 * Thrown when an external service (Stripe, etc.) fails.
 */
export class ExternalServiceError extends LindrAPIError {
  public readonly service: string;

  constructor(service: string, message: string, details?: unknown) {
    super(
      `${service} error: ${message}`,
      'EXTERNAL_SERVICE_ERROR',
      502,
      { service, ...((details as object) || {}) }
    );
    this.name = 'ExternalServiceError';
    this.service = service;
  }
}

/**
 * Convert any error to a LindrAPIError for consistent error handling.
 */
export function toLindrError(error: unknown): LindrAPIError {
  if (error instanceof LindrAPIError) {
    return error;
  }

  if (error instanceof Error) {
    return new LindrAPIError(
      error.message,
      'INTERNAL_ERROR',
      500,
      { originalError: error.name }
    );
  }

  return new LindrAPIError(
    'An unexpected error occurred',
    'INTERNAL_ERROR',
    500
  );
}

/**
 * Check if an error is a specific Lindr error type.
 */
export function isLindrError(error: unknown): error is LindrAPIError {
  return error instanceof LindrAPIError;
}
