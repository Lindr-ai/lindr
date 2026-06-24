"""
HTTP Client for Lindr API
"""

import asyncio
from typing import Any, Dict, Optional, TypeVar, Union

import httpx

from lindr.exceptions import LindrError, NetworkError, parse_error_response

T = TypeVar("T")

DEFAULT_BASE_URL = "https://api.lindr.dev"
DEFAULT_TIMEOUT = 30.0


class NetworkError(LindrError):
    """Raised when a network error occurs."""

    def __init__(self, message: str = "Network error"):
        super().__init__(message, "NETWORK_ERROR")


class TimeoutError(LindrError):
    """Raised when a request times out."""

    def __init__(self, message: str = "Request timed out"):
        super().__init__(message, "TIMEOUT_ERROR")


class HttpClient:
    """HTTP client for making requests to the Lindr API."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        base_url: str = DEFAULT_BASE_URL,
        timeout: float = DEFAULT_TIMEOUT,
    ):
        self.api_key = api_key
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self._client: Optional[httpx.Client] = None
        self._async_client: Optional[httpx.AsyncClient] = None

    def _get_headers(self) -> Dict[str, str]:
        """Get request headers."""
        headers = {
            "Content-Type": "application/json",
            "User-Agent": "lindr-python/0.1.0",
        }
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        return headers

    @property
    def client(self) -> httpx.Client:
        """Get or create the sync HTTP client."""
        if self._client is None:
            self._client = httpx.Client(
                base_url=self.base_url,
                headers=self._get_headers(),
                timeout=self.timeout,
            )
        return self._client

    @property
    def async_client(self) -> httpx.AsyncClient:
        """Get or create the async HTTP client."""
        if self._async_client is None:
            self._async_client = httpx.AsyncClient(
                base_url=self.base_url,
                headers=self._get_headers(),
                timeout=self.timeout,
            )
        return self._async_client

    def _handle_response(self, response: httpx.Response) -> Dict[str, Any]:
        """Handle the response and raise appropriate errors."""
        if response.status_code >= 400:
            try:
                body = response.json()
            except Exception:
                body = {"error": response.text}
            raise parse_error_response(response.status_code, body)

        if response.headers.get("content-type", "").startswith("application/json"):
            return response.json()
        return {}

    def request(
        self,
        method: str,
        path: str,
        json: Optional[Dict[str, Any]] = None,
        params: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Make a synchronous request."""
        # Filter out None values from params
        if params:
            params = {k: v for k, v in params.items() if v is not None}

        try:
            response = self.client.request(
                method=method,
                url=path,
                json=json,
                params=params,
            )
            return self._handle_response(response)
        except httpx.TimeoutException:
            raise TimeoutError()
        except httpx.RequestError as e:
            raise NetworkError(str(e))

    async def arequest(
        self,
        method: str,
        path: str,
        json: Optional[Dict[str, Any]] = None,
        params: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Make an asynchronous request."""
        # Filter out None values from params
        if params:
            params = {k: v for k, v in params.items() if v is not None}

        try:
            response = await self.async_client.request(
                method=method,
                url=path,
                json=json,
                params=params,
            )
            return self._handle_response(response)
        except httpx.TimeoutException:
            raise TimeoutError()
        except httpx.RequestError as e:
            raise NetworkError(str(e))

    def get(
        self, path: str, params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Make a GET request."""
        return self.request("GET", path, params=params)

    async def aget(
        self, path: str, params: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Make an async GET request."""
        return await self.arequest("GET", path, params=params)

    def post(
        self,
        path: str,
        json: Optional[Dict[str, Any]] = None,
        params: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Make a POST request."""
        return self.request("POST", path, json=json, params=params)

    async def apost(
        self,
        path: str,
        json: Optional[Dict[str, Any]] = None,
        params: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Make an async POST request."""
        return await self.arequest("POST", path, json=json, params=params)

    def put(
        self, path: str, json: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Make a PUT request."""
        return self.request("PUT", path, json=json)

    async def aput(
        self, path: str, json: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """Make an async PUT request."""
        return await self.arequest("PUT", path, json=json)

    def delete(self, path: str) -> Dict[str, Any]:
        """Make a DELETE request."""
        return self.request("DELETE", path)

    async def adelete(self, path: str) -> Dict[str, Any]:
        """Make an async DELETE request."""
        return await self.arequest("DELETE", path)

    def close(self) -> None:
        """Close the HTTP client."""
        if self._client:
            self._client.close()
            self._client = None

    async def aclose(self) -> None:
        """Close the async HTTP client."""
        if self._async_client:
            await self._async_client.aclose()
            self._async_client = None

    def __enter__(self) -> "HttpClient":
        return self

    def __exit__(self, *args: Any) -> None:
        self.close()

    async def __aenter__(self) -> "HttpClient":
        return self

    async def __aexit__(self, *args: Any) -> None:
        await self.aclose()
