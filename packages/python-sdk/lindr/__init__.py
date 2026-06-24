"""
Lindr SDK - LLM Personality Monitoring

Official Python SDK for Lindr. Monitor, evaluate, and ensure consistent
AI behavior with personality analysis.

Example:
    >>> from lindr import Lindr
    >>> client = Lindr(api_key="your-api-key")
    >>> result = client.analyze("Hello! How can I help you?")
    >>> print(result.scores.openness)  # 0.72
"""

from lindr.client import Lindr
from lindr.types import (
    AnalysisResult,
    PersonalityScores,
    Persona,
    Monitor,
    EvalRun,
    EvalResult,
    Dataset,
    DatasetPrompt,
    Checkpoint,
    Comparison,
    Alert,
    Session,
    ApiKey,
)
from lindr.exceptions import (
    LindrError,
    AuthenticationError,
    RateLimitError,
    ValidationError,
    NotFoundError,
    ServerError,
)

# Optional integrations (lazy loaded)
try:
    from lindr.integrations import LindrCallbackHandler
except ImportError:
    pass

__version__ = "0.1.0"

__all__ = [
    # Client
    "Lindr",
    # Types
    "AnalysisResult",
    "PersonalityScores",
    "Persona",
    "Monitor",
    "EvalRun",
    "EvalResult",
    "Dataset",
    "DatasetPrompt",
    "Checkpoint",
    "Comparison",
    "Alert",
    "Session",
    "ApiKey",
    # Exceptions
    "LindrError",
    "AuthenticationError",
    "RateLimitError",
    "ValidationError",
    "NotFoundError",
    "ServerError",
]
