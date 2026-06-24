"""
Checkpoints Resource
"""

from typing import Any, Dict, List, Literal, Optional

from lindr.http_client import HttpClient
from lindr.types import Checkpoint, EvalRun


class CheckpointsResource:
    """Resource for managing model checkpoints."""

    def __init__(self, client: HttpClient):
        self._client = client

    def list(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Checkpoint]:
        """List all checkpoints."""
        response = self._client.get(
            "/v1/checkpoints",
            params={"limit": limit, "offset": offset},
        )
        return [Checkpoint.model_validate(c) for c in response["checkpoints"]]

    async def alist(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Checkpoint]:
        """Async version of list."""
        response = await self._client.aget(
            "/v1/checkpoints",
            params={"limit": limit, "offset": offset},
        )
        return [Checkpoint.model_validate(c) for c in response["checkpoints"]]

    def get(self, checkpoint_id: str) -> Dict[str, Any]:
        """Get a checkpoint by ID with associated eval runs."""
        return self._client.get(f"/v1/checkpoints/{checkpoint_id}")

    async def aget(self, checkpoint_id: str) -> Dict[str, Any]:
        """Async version of get."""
        return await self._client.aget(f"/v1/checkpoints/{checkpoint_id}")

    def create(
        self,
        *,
        name: str,
        model_base: str,
        training_method: Optional[Literal["lora", "full", "dpo", "rlhf", "other"]] = None,
        training_config: Optional[Dict[str, Any]] = None,
        project_id: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> Checkpoint:
        """
        Create a new checkpoint.

        Args:
            name: Name of the checkpoint.
            model_base: Base model name.
            training_method: Training method used.
            training_config: Training configuration.
            project_id: Optional project ID.
            notes: Optional notes.

        Returns:
            Created checkpoint.

        Example:
            >>> checkpoint = client.checkpoints.create(
            ...     name="GPT-4 Support v2",
            ...     model_base="gpt-4",
            ...     training_method="lora",
            ...     training_config={"epochs": 3, "learning_rate": 2e-5},
            ... )
        """
        response = self._client.post(
            "/v1/checkpoints",
            json={
                "name": name,
                "modelBase": model_base,
                "trainingMethod": training_method,
                "trainingConfig": training_config,
                "projectId": project_id,
                "notes": notes,
            },
        )
        return Checkpoint.model_validate(response["checkpoint"])

    async def acreate(
        self,
        *,
        name: str,
        model_base: str,
        training_method: Optional[Literal["lora", "full", "dpo", "rlhf", "other"]] = None,
        training_config: Optional[Dict[str, Any]] = None,
        project_id: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> Checkpoint:
        """Async version of create."""
        response = await self._client.apost(
            "/v1/checkpoints",
            json={
                "name": name,
                "modelBase": model_base,
                "trainingMethod": training_method,
                "trainingConfig": training_config,
                "projectId": project_id,
                "notes": notes,
            },
        )
        return Checkpoint.model_validate(response["checkpoint"])

    def update(
        self,
        checkpoint_id: str,
        *,
        name: Optional[str] = None,
        notes: Optional[str] = None,
        training_config: Optional[Dict[str, Any]] = None,
    ) -> Checkpoint:
        """Update a checkpoint."""
        body: Dict[str, Any] = {}
        if name is not None:
            body["name"] = name
        if notes is not None:
            body["notes"] = notes
        if training_config is not None:
            body["trainingConfig"] = training_config

        response = self._client.put(f"/v1/checkpoints/{checkpoint_id}", json=body)
        return Checkpoint.model_validate(response["checkpoint"])

    async def aupdate(
        self,
        checkpoint_id: str,
        *,
        name: Optional[str] = None,
        notes: Optional[str] = None,
        training_config: Optional[Dict[str, Any]] = None,
    ) -> Checkpoint:
        """Async version of update."""
        body: Dict[str, Any] = {}
        if name is not None:
            body["name"] = name
        if notes is not None:
            body["notes"] = notes
        if training_config is not None:
            body["trainingConfig"] = training_config

        response = await self._client.aput(f"/v1/checkpoints/{checkpoint_id}", json=body)
        return Checkpoint.model_validate(response["checkpoint"])

    def delete(self, checkpoint_id: str) -> None:
        """Delete a checkpoint."""
        self._client.delete(f"/v1/checkpoints/{checkpoint_id}")

    async def adelete(self, checkpoint_id: str) -> None:
        """Async version of delete."""
        await self._client.adelete(f"/v1/checkpoints/{checkpoint_id}")
