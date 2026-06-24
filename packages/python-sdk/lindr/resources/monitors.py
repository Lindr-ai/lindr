"""
Monitors Resource
"""

from typing import Any, Dict, List, Literal, Optional

from lindr.http_client import HttpClient
from lindr.types import Alert, Monitor, Session


class MonitorsResource:
    """Resource for managing monitors."""

    def __init__(self, client: HttpClient):
        self._client = client

    def list(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        status: Optional[str] = None,
    ) -> List[Monitor]:
        """List all monitors."""
        response = self._client.get(
            "/v1/monitors",
            params={"limit": limit, "offset": offset, "status": status},
        )
        return [Monitor.model_validate(m) for m in response["monitors"]]

    async def alist(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        status: Optional[str] = None,
    ) -> List[Monitor]:
        """Async version of list."""
        response = await self._client.aget(
            "/v1/monitors",
            params={"limit": limit, "offset": offset, "status": status},
        )
        return [Monitor.model_validate(m) for m in response["monitors"]]

    def get(self, monitor_id: str) -> Monitor:
        """Get a monitor by ID."""
        response = self._client.get(f"/v1/monitors/{monitor_id}")
        return Monitor.model_validate(response["monitor"])

    async def aget(self, monitor_id: str) -> Monitor:
        """Async version of get."""
        response = await self._client.aget(f"/v1/monitors/{monitor_id}")
        return Monitor.model_validate(response["monitor"])

    def create(
        self,
        *,
        name: str,
        persona_id: str,
        endpoint: Optional[str] = None,
        provider: Optional[str] = None,
        alerts_enabled: bool = True,
        alert_channels: Optional[List[str]] = None,
        project_id: Optional[str] = None,
    ) -> Monitor:
        """
        Create a new monitor.

        Args:
            name: Name of the monitor.
            persona_id: ID of the persona to monitor against.
            endpoint: Optional endpoint URL.
            provider: Optional LLM provider name.
            alerts_enabled: Whether to enable alerts.
            alert_channels: Alert delivery channels (email, slack, webhook).
            project_id: Optional project ID.

        Returns:
            Created monitor.
        """
        response = self._client.post(
            "/v1/monitors",
            json={
                "name": name,
                "personaId": persona_id,
                "endpoint": endpoint,
                "provider": provider,
                "alertsEnabled": alerts_enabled,
                "alertChannels": alert_channels or [],
                "projectId": project_id,
            },
        )
        return Monitor.model_validate(response["monitor"])

    async def acreate(
        self,
        *,
        name: str,
        persona_id: str,
        endpoint: Optional[str] = None,
        provider: Optional[str] = None,
        alerts_enabled: bool = True,
        alert_channels: Optional[List[str]] = None,
        project_id: Optional[str] = None,
    ) -> Monitor:
        """Async version of create."""
        response = await self._client.apost(
            "/v1/monitors",
            json={
                "name": name,
                "personaId": persona_id,
                "endpoint": endpoint,
                "provider": provider,
                "alertsEnabled": alerts_enabled,
                "alertChannels": alert_channels or [],
                "projectId": project_id,
            },
        )
        return Monitor.model_validate(response["monitor"])

    def update(
        self,
        monitor_id: str,
        *,
        name: Optional[str] = None,
        persona_id: Optional[str] = None,
        status: Optional[Literal["active", "paused"]] = None,
        alerts_enabled: Optional[bool] = None,
        alert_channels: Optional[List[str]] = None,
    ) -> Monitor:
        """Update a monitor."""
        body: Dict[str, Any] = {}
        if name is not None:
            body["name"] = name
        if persona_id is not None:
            body["personaId"] = persona_id
        if status is not None:
            body["status"] = status
        if alerts_enabled is not None:
            body["alertsEnabled"] = alerts_enabled
        if alert_channels is not None:
            body["alertChannels"] = alert_channels

        response = self._client.put(f"/v1/monitors/{monitor_id}", json=body)
        return Monitor.model_validate(response["monitor"])

    async def aupdate(
        self,
        monitor_id: str,
        *,
        name: Optional[str] = None,
        persona_id: Optional[str] = None,
        status: Optional[Literal["active", "paused"]] = None,
        alerts_enabled: Optional[bool] = None,
        alert_channels: Optional[List[str]] = None,
    ) -> Monitor:
        """Async version of update."""
        body: Dict[str, Any] = {}
        if name is not None:
            body["name"] = name
        if persona_id is not None:
            body["personaId"] = persona_id
        if status is not None:
            body["status"] = status
        if alerts_enabled is not None:
            body["alertsEnabled"] = alerts_enabled
        if alert_channels is not None:
            body["alertChannels"] = alert_channels

        response = await self._client.aput(f"/v1/monitors/{monitor_id}", json=body)
        return Monitor.model_validate(response["monitor"])

    def delete(self, monitor_id: str) -> None:
        """Delete a monitor."""
        self._client.delete(f"/v1/monitors/{monitor_id}")

    async def adelete(self, monitor_id: str) -> None:
        """Async version of delete."""
        await self._client.adelete(f"/v1/monitors/{monitor_id}")

    def pause(self, monitor_id: str) -> Monitor:
        """Pause a monitor."""
        return self.update(monitor_id, status="paused")

    async def apause(self, monitor_id: str) -> Monitor:
        """Async version of pause."""
        return await self.aupdate(monitor_id, status="paused")

    def resume(self, monitor_id: str) -> Monitor:
        """Resume a paused monitor."""
        return self.update(monitor_id, status="active")

    async def aresume(self, monitor_id: str) -> Monitor:
        """Async version of resume."""
        return await self.aupdate(monitor_id, status="active")

    def sessions(
        self,
        monitor_id: str,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Session]:
        """List sessions for a monitor."""
        response = self._client.get(
            "/v1/sessions",
            params={"monitorId": monitor_id, "limit": limit, "offset": offset},
        )
        return [Session.model_validate(s) for s in response["sessions"]]

    async def asessions(
        self,
        monitor_id: str,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Session]:
        """Async version of sessions."""
        response = await self._client.aget(
            "/v1/sessions",
            params={"monitorId": monitor_id, "limit": limit, "offset": offset},
        )
        return [Session.model_validate(s) for s in response["sessions"]]

    def alerts(
        self,
        monitor_id: str,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        acknowledged: Optional[bool] = None,
    ) -> List[Alert]:
        """List alerts for a monitor."""
        response = self._client.get(
            "/v1/alerts",
            params={
                "monitorId": monitor_id,
                "limit": limit,
                "offset": offset,
                "acknowledged": acknowledged,
            },
        )
        return [Alert.model_validate(a) for a in response["alerts"]]

    async def aalerts(
        self,
        monitor_id: str,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        acknowledged: Optional[bool] = None,
    ) -> List[Alert]:
        """Async version of alerts."""
        response = await self._client.aget(
            "/v1/alerts",
            params={
                "monitorId": monitor_id,
                "limit": limit,
                "offset": offset,
                "acknowledged": acknowledged,
            },
        )
        return [Alert.model_validate(a) for a in response["alerts"]]
