"""
Personas Resource
"""

from typing import Any, Dict, List, Optional

from lindr.http_client import HttpClient
from lindr.types import AnalysisResult, Persona, PersonalityScores


class PersonasResource:
    """Resource for managing personas."""

    def __init__(self, client: HttpClient):
        self._client = client

    def list(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Persona]:
        """
        List all personas.

        Args:
            limit: Maximum number of personas to return.
            offset: Number of personas to skip.

        Returns:
            List of personas.
        """
        response = self._client.get(
            "/v1/personas",
            params={"limit": limit, "offset": offset},
        )
        return [Persona.model_validate(p) for p in response["personas"]]

    async def alist(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Persona]:
        """Async version of list."""
        response = await self._client.aget(
            "/v1/personas",
            params={"limit": limit, "offset": offset},
        )
        return [Persona.model_validate(p) for p in response["personas"]]

    def get(self, persona_id: str) -> Persona:
        """Get a persona by ID."""
        response = self._client.get(f"/v1/personas/{persona_id}")
        return Persona.model_validate(response["persona"])

    async def aget(self, persona_id: str) -> Persona:
        """Async version of get."""
        response = await self._client.aget(f"/v1/personas/{persona_id}")
        return Persona.model_validate(response["persona"])

    def create(
        self,
        *,
        name: str,
        target_scores: Dict[str, float],
        description: Optional[str] = None,
        tolerances: Optional[Dict[str, float]] = None,
        project_id: Optional[str] = None,
    ) -> Persona:
        """
        Create a new persona.

        Args:
            name: Name of the persona.
            target_scores: Target personality scores (all 10 dimensions required).
            description: Optional description.
            tolerances: Optional drift tolerances per dimension.
            project_id: Optional project ID.

        Returns:
            Created persona.

        Example:
            >>> persona = client.personas.create(
            ...     name="Helpful Assistant",
            ...     target_scores={
            ...         "openness": 0.8,
            ...         "conscientiousness": 0.9,
            ...         "extraversion": 0.7,
            ...         "agreeableness": 0.9,
            ...         "neuroticism": 0.2,
            ...         "assertiveness": 0.6,
            ...         "ambition": 0.7,
            ...         "resilience": 0.8,
            ...         "integrity": 0.95,
            ...         "curiosity": 0.8,
            ...     },
            ... )
        """
        response = self._client.post(
            "/v1/personas",
            json={
                "name": name,
                "description": description,
                "targetScores": target_scores,
                "tolerances": tolerances,
                "projectId": project_id,
            },
        )
        return Persona.model_validate(response["persona"])

    async def acreate(
        self,
        *,
        name: str,
        target_scores: Dict[str, float],
        description: Optional[str] = None,
        tolerances: Optional[Dict[str, float]] = None,
        project_id: Optional[str] = None,
    ) -> Persona:
        """Async version of create."""
        response = await self._client.apost(
            "/v1/personas",
            json={
                "name": name,
                "description": description,
                "targetScores": target_scores,
                "tolerances": tolerances,
                "projectId": project_id,
            },
        )
        return Persona.model_validate(response["persona"])

    def update(
        self,
        persona_id: str,
        *,
        name: Optional[str] = None,
        description: Optional[str] = None,
        target_scores: Optional[Dict[str, float]] = None,
        tolerances: Optional[Dict[str, float]] = None,
    ) -> Persona:
        """Update a persona."""
        body: Dict[str, Any] = {}
        if name is not None:
            body["name"] = name
        if description is not None:
            body["description"] = description
        if target_scores is not None:
            body["targetScores"] = target_scores
        if tolerances is not None:
            body["tolerances"] = tolerances

        response = self._client.put(f"/v1/personas/{persona_id}", json=body)
        return Persona.model_validate(response["persona"])

    async def aupdate(
        self,
        persona_id: str,
        *,
        name: Optional[str] = None,
        description: Optional[str] = None,
        target_scores: Optional[Dict[str, float]] = None,
        tolerances: Optional[Dict[str, float]] = None,
    ) -> Persona:
        """Async version of update."""
        body: Dict[str, Any] = {}
        if name is not None:
            body["name"] = name
        if description is not None:
            body["description"] = description
        if target_scores is not None:
            body["targetScores"] = target_scores
        if tolerances is not None:
            body["tolerances"] = tolerances

        response = await self._client.aput(f"/v1/personas/{persona_id}", json=body)
        return Persona.model_validate(response["persona"])

    def delete(self, persona_id: str) -> None:
        """Delete a persona."""
        self._client.delete(f"/v1/personas/{persona_id}")

    async def adelete(self, persona_id: str) -> None:
        """Async version of delete."""
        await self._client.adelete(f"/v1/personas/{persona_id}")

    def sandbox(self, persona_id: str, text: str) -> AnalysisResult:
        """
        Test text against a persona.

        Args:
            persona_id: Persona ID to test against.
            text: Text to analyze.

        Returns:
            Analysis result with drift from persona.
        """
        response = self._client.post(
            f"/v1/personas/{persona_id}/sandbox",
            json={"text": text},
        )
        return AnalysisResult.model_validate(response["analysis"])

    async def asandbox(self, persona_id: str, text: str) -> AnalysisResult:
        """Async version of sandbox."""
        response = await self._client.apost(
            f"/v1/personas/{persona_id}/sandbox",
            json={"text": text},
        )
        return AnalysisResult.model_validate(response["analysis"])
