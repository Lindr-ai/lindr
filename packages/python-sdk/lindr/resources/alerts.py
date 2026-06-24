"""
Alerts Resource
"""

from typing import Any, Dict, List, Optional

from lindr.http_client import HttpClient
from lindr.types import Alert


class AlertsResource:
    """Resource for managing alerts."""

    def __init__(self, client: HttpClient):
        self._client = client

    def list(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        monitor_id: Optional[str] = None,
        acknowledged: Optional[bool] = None,
        severity: Optional[str] = None,
    ) -> List[Alert]:
        """
        List all alerts.

        Args:
            limit: Maximum number of alerts to return.
            offset: Number of alerts to skip.
            monitor_id: Filter by monitor ID.
            acknowledged: Filter by acknowledgment status.
            severity: Filter by severity level.

        Returns:
            List of alerts.
        """
        response = self._client.get(
            "/v1/alerts",
            params={
                "limit": limit,
                "offset": offset,
                "monitorId": monitor_id,
                "acknowledged": acknowledged,
                "severity": severity,
            },
        )
        return [Alert.model_validate(a) for a in response["alerts"]]

    async def alist(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        monitor_id: Optional[str] = None,
        acknowledged: Optional[bool] = None,
        severity: Optional[str] = None,
    ) -> List[Alert]:
        """Async version of list."""
        response = await self._client.aget(
            "/v1/alerts",
            params={
                "limit": limit,
                "offset": offset,
                "monitorId": monitor_id,
                "acknowledged": acknowledged,
                "severity": severity,
            },
        )
        return [Alert.model_validate(a) for a in response["alerts"]]

    def get(self, alert_id: str) -> Alert:
        """Get an alert by ID."""
        response = self._client.get(f"/v1/alerts/{alert_id}")
        return Alert.model_validate(response["alert"])

    async def aget(self, alert_id: str) -> Alert:
        """Async version of get."""
        response = await self._client.aget(f"/v1/alerts/{alert_id}")
        return Alert.model_validate(response["alert"])

    def acknowledge(self, alert_id: str) -> Alert:
        """Acknowledge an alert."""
        response = self._client.post(f"/v1/alerts/{alert_id}/acknowledge")
        return Alert.model_validate(response["alert"])

    async def aacknowledge(self, alert_id: str) -> Alert:
        """Async version of acknowledge."""
        response = await self._client.apost(f"/v1/alerts/{alert_id}/acknowledge")
        return Alert.model_validate(response["alert"])

    def acknowledge_all(self, monitor_id: Optional[str] = None) -> Dict[str, int]:
        """
        Acknowledge all alerts.

        Args:
            monitor_id: Optional monitor ID to filter by.

        Returns:
            Dictionary with count of acknowledged alerts.
        """
        return self._client.post(
            "/v1/alerts/acknowledge-all",
            json={"monitorId": monitor_id} if monitor_id else None,
        )

    async def aacknowledge_all(self, monitor_id: Optional[str] = None) -> Dict[str, int]:
        """Async version of acknowledge_all."""
        return await self._client.apost(
            "/v1/alerts/acknowledge-all",
            json={"monitorId": monitor_id} if monitor_id else None,
        )
