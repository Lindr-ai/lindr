"""
Datasets Resource
"""

from typing import Any, Dict, List, Optional

from lindr.http_client import HttpClient
from lindr.types import Dataset


class DatasetsResource:
    """Resource for managing datasets."""

    def __init__(self, client: HttpClient):
        self._client = client

    def list(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Dataset]:
        """List all datasets."""
        response = self._client.get(
            "/v1/datasets",
            params={"limit": limit, "offset": offset},
        )
        return [Dataset.model_validate(d) for d in response["datasets"]]

    async def alist(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Dataset]:
        """Async version of list."""
        response = await self._client.aget(
            "/v1/datasets",
            params={"limit": limit, "offset": offset},
        )
        return [Dataset.model_validate(d) for d in response["datasets"]]

    def get(self, dataset_id: str) -> Dataset:
        """Get a dataset by ID."""
        response = self._client.get(f"/v1/datasets/{dataset_id}")
        return Dataset.model_validate(response["dataset"])

    async def aget(self, dataset_id: str) -> Dataset:
        """Async version of get."""
        response = await self._client.aget(f"/v1/datasets/{dataset_id}")
        return Dataset.model_validate(response["dataset"])

    def create(
        self,
        *,
        name: str,
        prompts: List[Dict[str, Any]],
        description: Optional[str] = None,
        project_id: Optional[str] = None,
    ) -> Dataset:
        """
        Create a new dataset.

        Args:
            name: Name of the dataset.
            prompts: List of prompts with messages.
            description: Optional description.
            project_id: Optional project ID.

        Returns:
            Created dataset.

        Example:
            >>> dataset = client.datasets.create(
            ...     name="Support Prompts",
            ...     prompts=[
            ...         {
            ...             "id": "1",
            ...             "messages": [{"role": "user", "content": "Hello"}],
            ...         },
            ...     ],
            ... )
        """
        response = self._client.post(
            "/v1/datasets",
            json={
                "name": name,
                "description": description,
                "prompts": prompts,
                "projectId": project_id,
            },
        )
        return Dataset.model_validate(response["dataset"])

    async def acreate(
        self,
        *,
        name: str,
        prompts: List[Dict[str, Any]],
        description: Optional[str] = None,
        project_id: Optional[str] = None,
    ) -> Dataset:
        """Async version of create."""
        response = await self._client.apost(
            "/v1/datasets",
            json={
                "name": name,
                "description": description,
                "prompts": prompts,
                "projectId": project_id,
            },
        )
        return Dataset.model_validate(response["dataset"])

    def update(
        self,
        dataset_id: str,
        *,
        name: Optional[str] = None,
        description: Optional[str] = None,
    ) -> Dataset:
        """Update a dataset."""
        body: Dict[str, Any] = {}
        if name is not None:
            body["name"] = name
        if description is not None:
            body["description"] = description

        response = self._client.put(f"/v1/datasets/{dataset_id}", json=body)
        return Dataset.model_validate(response["dataset"])

    async def aupdate(
        self,
        dataset_id: str,
        *,
        name: Optional[str] = None,
        description: Optional[str] = None,
    ) -> Dataset:
        """Async version of update."""
        body: Dict[str, Any] = {}
        if name is not None:
            body["name"] = name
        if description is not None:
            body["description"] = description

        response = await self._client.aput(f"/v1/datasets/{dataset_id}", json=body)
        return Dataset.model_validate(response["dataset"])

    def delete(self, dataset_id: str) -> None:
        """Delete a dataset."""
        self._client.delete(f"/v1/datasets/{dataset_id}")

    async def adelete(self, dataset_id: str) -> None:
        """Async version of delete."""
        await self._client.adelete(f"/v1/datasets/{dataset_id}")

    def add_prompts(
        self,
        dataset_id: str,
        prompts: List[Dict[str, Any]],
    ) -> Dataset:
        """Add prompts to a dataset."""
        response = self._client.post(
            f"/v1/datasets/{dataset_id}/prompts",
            json={"prompts": prompts},
        )
        return Dataset.model_validate(response["dataset"])

    async def aadd_prompts(
        self,
        dataset_id: str,
        prompts: List[Dict[str, Any]],
    ) -> Dataset:
        """Async version of add_prompts."""
        response = await self._client.apost(
            f"/v1/datasets/{dataset_id}/prompts",
            json={"prompts": prompts},
        )
        return Dataset.model_validate(response["dataset"])
