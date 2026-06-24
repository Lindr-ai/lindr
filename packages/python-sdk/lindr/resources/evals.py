"""
Evaluations Resource
"""

import asyncio
import time
from typing import Any, Dict, List, Optional, Tuple

from lindr.http_client import HttpClient
from lindr.types import Comparison, EvalResult, EvalRun


class EvalsResource:
    """Resource for managing evaluations."""

    def __init__(self, client: HttpClient):
        self._client = client

    def list(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        persona_id: Optional[str] = None,
        status: Optional[str] = None,
    ) -> List[EvalRun]:
        """List all evaluation runs."""
        response = self._client.get(
            "/v1/evals",
            params={
                "limit": limit,
                "offset": offset,
                "personaId": persona_id,
                "status": status,
            },
        )
        return [EvalRun.model_validate(e) for e in response["evalRuns"]]

    async def alist(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        persona_id: Optional[str] = None,
        status: Optional[str] = None,
    ) -> List[EvalRun]:
        """Async version of list."""
        response = await self._client.aget(
            "/v1/evals",
            params={
                "limit": limit,
                "offset": offset,
                "personaId": persona_id,
                "status": status,
            },
        )
        return [EvalRun.model_validate(e) for e in response["evalRuns"]]

    def get(self, eval_id: str) -> Tuple[EvalRun, Optional[List[EvalResult]]]:
        """Get an evaluation run by ID."""
        response = self._client.get(f"/v1/evals/{eval_id}")
        eval_run = EvalRun.model_validate(response["evalRun"])
        results = None
        if "results" in response and response["results"]:
            results = [EvalResult.model_validate(r) for r in response["results"]]
        return eval_run, results

    async def aget(self, eval_id: str) -> Tuple[EvalRun, Optional[List[EvalResult]]]:
        """Async version of get."""
        response = await self._client.aget(f"/v1/evals/{eval_id}")
        eval_run = EvalRun.model_validate(response["evalRun"])
        results = None
        if "results" in response and response["results"]:
            results = [EvalResult.model_validate(r) for r in response["results"]]
        return eval_run, results

    def create(
        self,
        *,
        name: str,
        persona_id: str,
        dataset_id: Optional[str] = None,
        checkpoint_id: Optional[str] = None,
        project_id: Optional[str] = None,
        model_name: Optional[str] = None,
        monitor_id: Optional[str] = None,
        samples: Optional[List[Dict[str, Any]]] = None,
        options: Optional[Dict[str, Any]] = None,
    ) -> EvalRun:
        """
        Create a new evaluation run.

        Args:
            name: Name of the evaluation.
            persona_id: ID of the persona to evaluate against.
            dataset_id: Optional dataset ID.
            checkpoint_id: Optional checkpoint ID.
            project_id: Optional project ID.
            model_name: Optional model name.
            monitor_id: Optional monitor ID.
            samples: Optional inline samples to evaluate.
            options: Optional evaluation options.

        Returns:
            Created evaluation run.

        Example:
            >>> eval_run = client.evals.create(
            ...     name="GPT-4 Test",
            ...     persona_id="helpful-assistant",
            ...     samples=[
            ...         {"id": "1", "content": "Hello!"},
            ...         {"id": "2", "content": "How can I help?"},
            ...     ],
            ... )
        """
        response = self._client.post(
            "/v1/evals",
            json={
                "name": name,
                "personaId": persona_id,
                "datasetId": dataset_id,
                "checkpointId": checkpoint_id,
                "projectId": project_id,
                "modelName": model_name,
                "monitorId": monitor_id,
                "samples": samples,
                "options": options,
            },
        )
        return EvalRun.model_validate(response["evalRun"])

    async def acreate(
        self,
        *,
        name: str,
        persona_id: str,
        dataset_id: Optional[str] = None,
        checkpoint_id: Optional[str] = None,
        project_id: Optional[str] = None,
        model_name: Optional[str] = None,
        monitor_id: Optional[str] = None,
        samples: Optional[List[Dict[str, Any]]] = None,
        options: Optional[Dict[str, Any]] = None,
    ) -> EvalRun:
        """Async version of create."""
        response = await self._client.apost(
            "/v1/evals",
            json={
                "name": name,
                "personaId": persona_id,
                "datasetId": dataset_id,
                "checkpointId": checkpoint_id,
                "projectId": project_id,
                "modelName": model_name,
                "monitorId": monitor_id,
                "samples": samples,
                "options": options,
            },
        )
        return EvalRun.model_validate(response["evalRun"])

    def wait(
        self,
        eval_id: str,
        *,
        interval: float = 2.0,
        timeout: float = 600.0,
    ) -> Tuple[EvalRun, Optional[List[EvalResult]]]:
        """
        Wait for an evaluation to complete.

        Args:
            eval_id: Evaluation run ID.
            interval: Polling interval in seconds.
            timeout: Maximum time to wait in seconds.

        Returns:
            Completed evaluation run with results.
        """
        start_time = time.time()
        while time.time() - start_time < timeout:
            eval_run, results = self.get(eval_id)
            if eval_run.status in ("completed", "failed"):
                return eval_run, results
            time.sleep(interval)
        raise TimeoutError(f"Eval {eval_id} timed out after {timeout}s")

    async def await_(
        self,
        eval_id: str,
        *,
        interval: float = 2.0,
        timeout: float = 600.0,
    ) -> Tuple[EvalRun, Optional[List[EvalResult]]]:
        """Async version of wait."""
        start_time = time.time()
        while time.time() - start_time < timeout:
            eval_run, results = await self.aget(eval_id)
            if eval_run.status in ("completed", "failed"):
                return eval_run, results
            await asyncio.sleep(interval)
        raise TimeoutError(f"Eval {eval_id} timed out after {timeout}s")

    def compare(
        self,
        *,
        baseline_eval_id: str,
        candidate_eval_id: str,
        name: Optional[str] = None,
        project_id: Optional[str] = None,
    ) -> Comparison:
        """
        Create a comparison between two evaluation runs.

        Args:
            baseline_eval_id: ID of the baseline evaluation.
            candidate_eval_id: ID of the candidate evaluation.
            name: Optional name for the comparison.
            project_id: Optional project ID.

        Returns:
            Comparison result.

        Example:
            >>> comparison = client.evals.compare(
            ...     baseline_eval_id="eval-1",
            ...     candidate_eval_id="eval-2",
            ... )
            >>> print(comparison.recommendation)  # "ship", "review", or "reject"
        """
        response = self._client.post(
            "/v1/comparisons",
            json={
                "name": name,
                "baselineEvalId": baseline_eval_id,
                "candidateEvalId": candidate_eval_id,
                "projectId": project_id,
            },
        )
        return Comparison.model_validate(response["comparison"])

    async def acompare(
        self,
        *,
        baseline_eval_id: str,
        candidate_eval_id: str,
        name: Optional[str] = None,
        project_id: Optional[str] = None,
    ) -> Comparison:
        """Async version of compare."""
        response = await self._client.apost(
            "/v1/comparisons",
            json={
                "name": name,
                "baselineEvalId": baseline_eval_id,
                "candidateEvalId": candidate_eval_id,
                "projectId": project_id,
            },
        )
        return Comparison.model_validate(response["comparison"])

    def get_comparison(self, comparison_id: str) -> Dict[str, Any]:
        """Get a comparison by ID with full details."""
        return self._client.get(f"/v1/comparisons/{comparison_id}")

    async def aget_comparison(self, comparison_id: str) -> Dict[str, Any]:
        """Async version of get_comparison."""
        return await self._client.aget(f"/v1/comparisons/{comparison_id}")

    def list_comparisons(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Comparison]:
        """List all comparisons."""
        response = self._client.get(
            "/v1/comparisons",
            params={"limit": limit, "offset": offset},
        )
        return [Comparison.model_validate(c) for c in response["comparisons"]]

    async def alist_comparisons(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Comparison]:
        """Async version of list_comparisons."""
        response = await self._client.aget(
            "/v1/comparisons",
            params={"limit": limit, "offset": offset},
        )
        return [Comparison.model_validate(c) for c in response["comparisons"]]
