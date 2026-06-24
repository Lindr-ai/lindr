"""
LangChain Integration

Provides a callback handler for automatic personality monitoring
of LangChain LLM calls.
"""

from typing import Any, Dict, List, Optional, Union
from uuid import UUID

try:
    from langchain_core.callbacks import BaseCallbackHandler
    from langchain_core.outputs import LLMResult

    LANGCHAIN_AVAILABLE = True
except ImportError:
    LANGCHAIN_AVAILABLE = False
    BaseCallbackHandler = object  # type: ignore

from lindr import Lindr


class LindrCallbackHandler(BaseCallbackHandler if LANGCHAIN_AVAILABLE else object):
    """
    LangChain callback handler for Lindr personality monitoring.

    Automatically analyzes LLM responses and logs personality metrics.

    Example:
        >>> from langchain_openai import ChatOpenAI
        >>> from lindr.integrations.langchain import LindrCallbackHandler
        >>>
        >>> handler = LindrCallbackHandler(
        ...     api_key="your-lindr-api-key",
        ...     persona_id="helpful-assistant",
        ... )
        >>>
        >>> llm = ChatOpenAI(callbacks=[handler])
        >>> response = llm.invoke("Hello!")
        >>> # Response is automatically analyzed and logged to Lindr

    Args:
        api_key: Lindr API key for authentication.
        base_url: Base URL of the Lindr API (default: https://api.lindr.dev).
        persona_id: Optional persona ID to compare responses against.
        monitor_id: Optional monitor ID for tracking.
        on_analysis: Optional callback function called with analysis results.
        log_prompts: Whether to include prompts in the analysis metadata (default: False).
    """

    def __init__(
        self,
        api_key: Optional[str] = None,
        base_url: str = "https://api.lindr.dev",
        persona_id: Optional[str] = None,
        monitor_id: Optional[str] = None,
        on_analysis: Optional[callable] = None,
        log_prompts: bool = False,
    ):
        if not LANGCHAIN_AVAILABLE:
            raise ImportError(
                "LangChain is required for this integration. "
                "Install it with: pip install langchain-core"
            )

        super().__init__()
        self.client = Lindr(api_key=api_key, base_url=base_url)
        self.persona_id = persona_id
        self.monitor_id = monitor_id
        self.on_analysis = on_analysis
        self.log_prompts = log_prompts

        # Store prompts temporarily keyed by run_id
        self._prompts: Dict[str, List[str]] = {}

    def on_llm_start(
        self,
        serialized: Dict[str, Any],
        prompts: List[str],
        *,
        run_id: UUID,
        parent_run_id: Optional[UUID] = None,
        tags: Optional[List[str]] = None,
        metadata: Optional[Dict[str, Any]] = None,
        **kwargs: Any,
    ) -> None:
        """Store prompts for later use in analysis."""
        if self.log_prompts:
            self._prompts[str(run_id)] = prompts

    def on_llm_end(
        self,
        response: "LLMResult",
        *,
        run_id: UUID,
        parent_run_id: Optional[UUID] = None,
        tags: Optional[List[str]] = None,
        **kwargs: Any,
    ) -> None:
        """Analyze the LLM response and log to Lindr."""
        run_id_str = str(run_id)

        for generation_list in response.generations:
            for generation in generation_list:
                text = generation.text
                if not text:
                    continue

                # Build metadata
                analysis_metadata: Dict[str, Any] = {
                    "source": "langchain",
                    "run_id": run_id_str,
                }

                if self.log_prompts and run_id_str in self._prompts:
                    analysis_metadata["prompts"] = self._prompts[run_id_str]

                if response.llm_output:
                    if "model_name" in response.llm_output:
                        analysis_metadata["model"] = response.llm_output["model_name"]
                    if "token_usage" in response.llm_output:
                        analysis_metadata["token_usage"] = response.llm_output[
                            "token_usage"
                        ]

                try:
                    # Analyze the response
                    result = self.client.analyze(
                        text,
                        persona_id=self.persona_id,
                        metadata=analysis_metadata,
                    )

                    # Call optional callback
                    if self.on_analysis:
                        self.on_analysis(result, text, analysis_metadata)

                except Exception as e:
                    # Don't fail the LLM call if analysis fails
                    # Just log the error
                    print(f"Lindr analysis failed: {e}")

        # Clean up stored prompts
        if run_id_str in self._prompts:
            del self._prompts[run_id_str]

    def on_llm_error(
        self,
        error: BaseException,
        *,
        run_id: UUID,
        parent_run_id: Optional[UUID] = None,
        tags: Optional[List[str]] = None,
        **kwargs: Any,
    ) -> None:
        """Clean up on error."""
        run_id_str = str(run_id)
        if run_id_str in self._prompts:
            del self._prompts[run_id_str]


class LindrAsyncCallbackHandler(LindrCallbackHandler):
    """
    Async version of the LangChain callback handler.

    Example:
        >>> from langchain_openai import ChatOpenAI
        >>> from lindr.integrations.langchain import LindrAsyncCallbackHandler
        >>>
        >>> handler = LindrAsyncCallbackHandler(
        ...     api_key="your-lindr-api-key",
        ...     persona_id="helpful-assistant",
        ... )
        >>>
        >>> llm = ChatOpenAI(callbacks=[handler])
        >>> response = await llm.ainvoke("Hello!")
    """

    async def on_llm_end(
        self,
        response: "LLMResult",
        *,
        run_id: UUID,
        parent_run_id: Optional[UUID] = None,
        tags: Optional[List[str]] = None,
        **kwargs: Any,
    ) -> None:
        """Async version of on_llm_end."""
        run_id_str = str(run_id)

        for generation_list in response.generations:
            for generation in generation_list:
                text = generation.text
                if not text:
                    continue

                # Build metadata
                analysis_metadata: Dict[str, Any] = {
                    "source": "langchain",
                    "run_id": run_id_str,
                }

                if self.log_prompts and run_id_str in self._prompts:
                    analysis_metadata["prompts"] = self._prompts[run_id_str]

                if response.llm_output:
                    if "model_name" in response.llm_output:
                        analysis_metadata["model"] = response.llm_output["model_name"]
                    if "token_usage" in response.llm_output:
                        analysis_metadata["token_usage"] = response.llm_output[
                            "token_usage"
                        ]

                try:
                    # Analyze the response asynchronously
                    result = await self.client.aanalyze(
                        text,
                        persona_id=self.persona_id,
                        metadata=analysis_metadata,
                    )

                    # Call optional callback
                    if self.on_analysis:
                        self.on_analysis(result, text, analysis_metadata)

                except Exception as e:
                    print(f"Lindr analysis failed: {e}")

        # Clean up stored prompts
        if run_id_str in self._prompts:
            del self._prompts[run_id_str]
