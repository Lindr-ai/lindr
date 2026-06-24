"""
Analyze Resource
"""

import asyncio
import time
from typing import Any, Dict, List, Optional

from lindr.http_client import HttpClient
from lindr.types import AnalysisResult, BatchAnalysisResult


class AnalyzeResource:
    """Resource for personality analysis."""

    def __init__(self, client: HttpClient):
        self._client = client

    def analyze(
        self,
        text: str,
        *,
        persona_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> AnalysisResult:
        """
        Analyze text for personality traits.

        Args:
            text: The text to analyze.
            persona_id: Optional persona ID to compare against.
            metadata: Optional metadata to attach.

        Returns:
            Analysis result with personality scores.

        Example:
            >>> result = client.analyze("Hello! How can I help?")
            >>> print(result.scores.openness)  # 0.72
        """
        response = self._client.post(
            "/v1/playground",
            json={
                "text": text,
                "personaId": persona_id,
                "metadata": metadata,
            },
        )
        return AnalysisResult.model_validate(response["analysis"])

    async def aanalyze(
        self,
        text: str,
        *,
        persona_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> AnalysisResult:
        """Async version of analyze."""
        response = await self._client.apost(
            "/v1/playground",
            json={
                "text": text,
                "personaId": persona_id,
                "metadata": metadata,
            },
        )
        return AnalysisResult.model_validate(response["analysis"])

    def batch(
        self,
        texts: List[str],
        *,
        persona_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> BatchAnalysisResult:
        """
        Analyze multiple texts in a batch.

        Args:
            texts: List of texts to analyze.
            persona_id: Optional persona ID to compare against.
            metadata: Optional metadata to attach.

        Returns:
            Batch analysis result.
        """
        response = self._client.post(
            "/v1/analyze/batch",
            json={
                "texts": texts,
                "personaId": persona_id,
                "metadata": metadata,
            },
        )
        return BatchAnalysisResult.model_validate(response)

    async def abatch(
        self,
        texts: List[str],
        *,
        persona_id: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> BatchAnalysisResult:
        """Async version of batch."""
        response = await self._client.apost(
            "/v1/analyze/batch",
            json={
                "texts": texts,
                "personaId": persona_id,
                "metadata": metadata,
            },
        )
        return BatchAnalysisResult.model_validate(response)

    def get_batch(self, batch_id: str) -> BatchAnalysisResult:
        """Get batch analysis status and results."""
        response = self._client.get(f"/v1/analyze/batch/{batch_id}")
        return BatchAnalysisResult.model_validate(response)

    async def aget_batch(self, batch_id: str) -> BatchAnalysisResult:
        """Async version of get_batch."""
        response = await self._client.aget(f"/v1/analyze/batch/{batch_id}")
        return BatchAnalysisResult.model_validate(response)

    def wait_for_batch(
        self,
        batch_id: str,
        *,
        interval: float = 1.0,
        timeout: float = 300.0,
    ) -> BatchAnalysisResult:
        """
        Poll for batch completion.

        Args:
            batch_id: The batch ID to poll.
            interval: Polling interval in seconds.
            timeout: Maximum time to wait in seconds.

        Returns:
            Completed batch result.

        Raises:
            TimeoutError: If the batch doesn't complete in time.
        """
        start_time = time.time()
        while time.time() - start_time < timeout:
            batch = self.get_batch(batch_id)
            if batch.status in ("completed", "failed"):
                return batch
            time.sleep(interval)
        raise TimeoutError(f"Batch {batch_id} timed out after {timeout}s")

    async def await_for_batch(
        self,
        batch_id: str,
        *,
        interval: float = 1.0,
        timeout: float = 300.0,
    ) -> BatchAnalysisResult:
        """Async version of wait_for_batch."""
        start_time = time.time()
        while time.time() - start_time < timeout:
            batch = await self.aget_batch(batch_id)
            if batch.status in ("completed", "failed"):
                return batch
            await asyncio.sleep(interval)
        raise TimeoutError(f"Batch {batch_id} timed out after {timeout}s")
