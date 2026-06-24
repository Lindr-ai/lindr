"""
Lindr SDK Exceptions
"""

from typing import Any, Dict, Optional


class LindrError(Exception):
    """Base exception for Lindr SDK errors."""

    def __init__(
        self,
        message: str,
        code: str = "UNKNOWN_ERROR",
        status: Optional[int] = None,
        details: Optional[Dict[str, Any]] = None,
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status = status
        self.details = details or {}

    def __str__(self) -> str:
        return f"{self.code}: {self.message}"


class AuthenticationError(LindrError):
    """Raised when authentication fails (401)."""

    def __init__(self, message: str = "Invalid or missing API key"):
        super().__init__(message, "AUTHENTICATION_ERROR", 401)


class RateLimitError(LindrError):
    """Raised when rate limit is exceeded (429)."""

    def __init__(
        self, message: str = "Rate limit exceeded", retry_after: Optional[int] = None
    ):
        super().__init__(message, "RATE_LIMIT_ERROR", 429)
        self.retry_after = retry_after


class ValidationError(LindrError):
    """Raised when request validation fails (400)."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None):
        super().__init__(message, "VALIDATION_ERROR", 400, details)


class NotFoundError(LindrError):
    """Raised when a resource is not found (404)."""

    def __init__(self, resource: str, resource_id: Optional[str] = None):
        if resource_id:
            message = f"{resource} with ID '{resource_id}' not found"
        else:
            message = f"{resource} not found"
        super().__init__(message, "NOT_FOUND_ERROR", 404)


class ServerError(LindrError):
    """Raised when the server returns an error (5xx)."""

    def __init__(self, message: str = "Internal server error"):
        super().__init__(message, "SERVER_ERROR", 500)


def parse_error_response(status: int, body: Dict[str, Any]) -> LindrError:
    """Parse an error response and return the appropriate exception."""
    message = body.get("error") or body.get("message") or "Unknown error"
    details = body.get("details")

    if status == 400:
        return ValidationError(message, details)
    elif status == 401:
        return AuthenticationError(message)
    elif status == 404:
        return NotFoundError("Resource")
    elif status == 429:
        retry_after = body.get("retryAfter")
        return RateLimitError(message, retry_after)
    elif status >= 500:
        return ServerError(message)
    else:
        return LindrError(message, "API_ERROR", status, details)
