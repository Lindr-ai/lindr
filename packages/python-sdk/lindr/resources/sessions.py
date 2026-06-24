"""
Sessions Resource
"""

from typing import Any, Dict, List, Optional

from lindr.http_client import HttpClient
from lindr.types import Session


class SessionsResource:
    """Resource for viewing sessions."""

    def __init__(self, client: HttpClient):
        self._client = client

    def list(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        monitor_id: Optional[str] = None,
        flagged: Optional[bool] = None,
    ) -> List[Session]:
        """
        List all sessions.

        Args:
            limit: Maximum number of sessions to return.
            offset: Number of sessions to skip.
            monitor_id: Filter by monitor ID.
            flagged: Filter by flagged status.

        Returns:
            List of sessions.
        """
        response = self._client.get(
            "/v1/sessions",
            params={
                "limit": limit,
                "offset": offset,
                "monitorId": monitor_id,
                "flagged": flagged,
            },
        )
        return [Session.model_validate(s) for s in response["sessions"]]

    async def alist(
        self,
        *,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        monitor_id: Optional[str] = None,
        flagged: Optional[bool] = None,
    ) -> List[Session]:
        """Async version of list."""
        response = await self._client.aget(
            "/v1/sessions",
            params={
                "limit": limit,
                "offset": offset,
                "monitorId": monitor_id,
                "flagged": flagged,
            },
        )
        return [Session.model_validate(s) for s in response["sessions"]]

    def get(self, session_id: str) -> Session:
        """Get a session by ID."""
        response = self._client.get(f"/v1/sessions/{session_id}")
        return Session.model_validate(response["session"])

    async def aget(self, session_id: str) -> Session:
        """Async version of get."""
        response = await self._client.aget(f"/v1/sessions/{session_id}")
        return Session.model_validate(response["session"])

    def stats(
        self,
        *,
        monitor_id: Optional[str] = None,
        days: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Get session statistics.

        Args:
            monitor_id: Filter by monitor ID.
            days: Number of days to include.

        Returns:
            Session statistics.
        """
        return self._client.get(
            "/v1/sessions/stats",
            params={"monitorId": monitor_id, "days": days},
        )

    async def astats(
        self,
        *,
        monitor_id: Optional[str] = None,
        days: Optional[int] = None,
    ) -> Dict[str, Any]:
        """Async version of stats."""
        return await self._client.aget(
            "/v1/sessions/stats",
            params={"monitorId": monitor_id, "days": days},
        )
