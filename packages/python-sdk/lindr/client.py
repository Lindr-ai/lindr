"""
Lindr SDK Client
"""

from typing import Any, Dict, Optional

from lindr.http_client import HttpClient
from lindr.resources import (
    AlertsResource,
    AnalyzeResource,
    CheckpointsResource,
    DatasetsResource,
    EvalsResource,
    MonitorsResource,
    PersonasResource,
    SessionsResource,
)
from lindr.types import AnalysisResult


class Lindr:
    """
    Lindr SDK Client for LLM personality monitoring.

    Example:
        >>> from lindr import Lindr
        >>> client = Lindr(api_key="your-api-key")
        >>> result = client.analyze("Hello! How can I help?")
        >>> print(result.scores.openness)  # 0.72

    Args:
        api_key: API key for authentication.
        base_url: Base URL of the Lindr API (default: https://api.lindr.dev).
        timeout: Request timeout in seconds (default: 30.0).
    """

    def __init__(
        self,
        api_key: Optional[str] = None,
        base_url: str = "https://api.lindr.dev",
        timeout: float = 30.0,
    ):
        self._http_client = HttpClient(
            api_key=api_key,
            base_url=base_url,
            timeout=timeout,
        )

        # Initialize resources
        self._analyze = AnalyzeResource(self._http_client)
        self.personas = PersonasResource(self._http_client)
        self.monitors = MonitorsResource(self._http_client)
        self.evals = EvalsResource(self._http_client)
        self.datasets = DatasetsResource(self._http_client)
        self.checkpoints = CheckpointsResource(self._http_client)
        self.alerts = AlertsResource(self._http_client)
        self.sessions = SessionsResource(self._http_client)

    def analyze(
        self,
        text: str,
        *,
        persona_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> AnalysisResult:
        """
        Analyze text for personality traits.

        Convenience method that wraps `client.analyze.analyze()`.

        Args:
            text: The text to analyze.
            persona_id: Optional persona ID to compare against.
            metadata: Optional metadata to attach.

        Returns:
            Analysis result with personality scores.

        Example:
            >>> result = client.analyze("Hello! How can I help you today?")
            >>> print(result.scores.openness)      # 0.72
            >>> print(result.scores.agreeableness) # 0.85
        """
        return self._analyze.analyze(text, persona_id=persona_id, metadata=metadata)

    async def aanalyze(
        self,
        text: str,
        *,
        persona_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> AnalysisResult:
        """Async version of analyze."""
        return await self._analyze.aanalyze(
            text, persona_id=persona_id, metadata=metadata
        )

    @property
    def batch(self) -> AnalyzeResource:
        """Access batch analysis methods."""
        return self._analyze

    def close(self) -> None:
        """Close the HTTP client."""
        self._http_client.close()

    async def aclose(self) -> None:
        """Close the async HTTP client."""
        await self._http_client.aclose()

    def __enter__(self) -> "Lindr":
        return self

    def __exit__(self, *args: Any) -> None:
        self.close()

    async def __aenter__(self) -> "Lindr":
        return self

    async def __aexit__(self, *args: Any) -> None:
        await self.aclose()
