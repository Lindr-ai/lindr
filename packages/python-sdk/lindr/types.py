"""
Lindr SDK Types
"""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class PersonalityScores(BaseModel):
    """Personality scores across 10 dimensions."""

    openness: float = Field(ge=0, le=1)
    conscientiousness: float = Field(ge=0, le=1)
    extraversion: float = Field(ge=0, le=1)
    agreeableness: float = Field(ge=0, le=1)
    neuroticism: float = Field(ge=0, le=1)
    assertiveness: float = Field(ge=0, le=1)
    ambition: float = Field(ge=0, le=1)
    resilience: float = Field(ge=0, le=1)
    integrity: float = Field(ge=0, le=1)
    curiosity: float = Field(ge=0, le=1)


class AnalysisResult(BaseModel):
    """Result of a personality analysis."""

    id: str
    text: str
    scores: PersonalityScores
    confidence: Optional[PersonalityScores] = None
    overall_confidence: Literal["high", "medium", "low"] = Field(alias="overallConfidence")
    drift: Optional[float] = None
    drift_details: Optional[Dict[str, float]] = Field(default=None, alias="driftDetails")
    flagged: bool
    flag_reason: Optional[str] = Field(default=None, alias="flagReason")
    created_at: datetime = Field(alias="createdAt")

    class Config:
        populate_by_name = True


class BatchAnalysisResult(BaseModel):
    """Result of a batch analysis."""

    id: str
    status: Literal["pending", "processing", "completed", "failed"]
    results: Optional[List[AnalysisResult]] = None
    total_count: int = Field(alias="totalCount")
    completed_count: int = Field(alias="completedCount")
    error_message: Optional[str] = Field(default=None, alias="errorMessage")

    class Config:
        populate_by_name = True


class Persona(BaseModel):
    """A target personality profile."""

    id: str
    org_id: str = Field(alias="orgId")
    name: str
    description: Optional[str] = None
    target_scores: PersonalityScores = Field(alias="targetScores")
    tolerances: Optional[Dict[str, float]] = None
    project_id: Optional[str] = Field(default=None, alias="projectId")
    created_at: datetime = Field(alias="createdAt")
    updated_at: datetime = Field(alias="updatedAt")

    class Config:
        populate_by_name = True


class Monitor(BaseModel):
    """A personality monitor for an LLM endpoint."""

    id: str
    org_id: str = Field(alias="orgId")
    name: str
    persona_id: str = Field(alias="personaId")
    persona_name: Optional[str] = Field(default=None, alias="personaName")
    endpoint: Optional[str] = None
    provider: Optional[str] = None
    status: Literal["active", "paused", "error"]
    alerts_enabled: bool = Field(alias="alertsEnabled")
    alert_channels: List[str] = Field(alias="alertChannels")
    session_count: int = Field(alias="sessionCount")
    avg_drift: Optional[float] = Field(default=None, alias="avgDrift")
    last_session_at: Optional[datetime] = Field(default=None, alias="lastSessionAt")
    created_at: datetime = Field(alias="createdAt")
    updated_at: datetime = Field(alias="updatedAt")

    class Config:
        populate_by_name = True


class Message(BaseModel):
    """A chat message."""

    role: str
    content: str


class EvalResult(BaseModel):
    """Result of a single evaluation sample."""

    id: str
    eval_run_id: str = Field(alias="evalRunId")
    sample_id: str = Field(alias="sampleId")
    input_prompt: Optional[Dict[str, Any]] = Field(default=None, alias="inputPrompt")
    response_content: Optional[str] = Field(default=None, alias="responseContent")
    scores: PersonalityScores
    confidence: Optional[PersonalityScores] = None
    overall_confidence: Optional[Literal["high", "medium", "low"]] = Field(
        default=None, alias="overallConfidence"
    )
    drift: float
    drift_details: Dict[str, float] = Field(alias="driftDetails")
    flagged: bool
    flag_reason: Optional[str] = Field(default=None, alias="flagReason")
    created_at: datetime = Field(alias="createdAt")

    class Config:
        populate_by_name = True


class EvalRun(BaseModel):
    """An evaluation run."""

    id: str
    org_id: str = Field(alias="orgId")
    name: str
    persona_id: str = Field(alias="personaId")
    persona_name: Optional[str] = Field(default=None, alias="personaName")
    dataset_id: Optional[str] = Field(default=None, alias="datasetId")
    checkpoint_id: Optional[str] = Field(default=None, alias="checkpointId")
    project_id: Optional[str] = Field(default=None, alias="projectId")
    model_name: Optional[str] = Field(default=None, alias="modelName")
    status: Literal["pending", "running", "completed", "failed"]
    sample_count: Optional[int] = Field(default=None, alias="sampleCount")
    avg_scores: Optional[PersonalityScores] = Field(default=None, alias="avgScores")
    avg_drift: Optional[float] = Field(default=None, alias="avgDrift")
    flagged_count: Optional[int] = Field(default=None, alias="flaggedCount")
    error_message: Optional[str] = Field(default=None, alias="errorMessage")
    created_at: datetime = Field(alias="createdAt")
    completed_at: Optional[datetime] = Field(default=None, alias="completedAt")

    class Config:
        populate_by_name = True


class DimensionDiff(BaseModel):
    """Difference in a personality dimension between two evaluations."""

    baseline_avg: float = Field(alias="baselineAvg")
    candidate_avg: float = Field(alias="candidateAvg")
    delta: float
    delta_percent: float = Field(alias="deltaPercent")
    direction: Literal["toward_target", "away_from_target", "neutral"]
    significant: bool

    class Config:
        populate_by_name = True


class Comparison(BaseModel):
    """A comparison between two evaluation runs."""

    id: str
    org_id: str = Field(alias="orgId")
    name: Optional[str] = None
    baseline_eval_id: str = Field(alias="baselineEvalId")
    candidate_eval_id: str = Field(alias="candidateEvalId")
    project_id: Optional[str] = Field(default=None, alias="projectId")
    diff: Dict[str, DimensionDiff]
    overall_improvement: float = Field(alias="overallImprovement")
    recommendation: Literal["ship", "review", "reject"]
    created_at: datetime = Field(alias="createdAt")

    class Config:
        populate_by_name = True


class DatasetPrompt(BaseModel):
    """A prompt in a dataset."""

    id: str
    messages: List[Message]
    category: Optional[str] = None


class Dataset(BaseModel):
    """A dataset of prompts for evaluation."""

    id: str
    org_id: str = Field(alias="orgId")
    name: str
    description: Optional[str] = None
    project_id: Optional[str] = Field(default=None, alias="projectId")
    prompt_count: int = Field(alias="promptCount")
    prompts: Optional[List[DatasetPrompt]] = None
    created_at: datetime = Field(alias="createdAt")
    updated_at: datetime = Field(alias="updatedAt")

    class Config:
        populate_by_name = True


class Checkpoint(BaseModel):
    """A model checkpoint."""

    id: str
    org_id: str = Field(alias="orgId")
    name: str
    model_base: str = Field(alias="modelBase")
    training_method: Optional[Literal["lora", "full", "dpo", "rlhf", "other"]] = Field(
        default=None, alias="trainingMethod"
    )
    training_config: Optional[Dict[str, Any]] = Field(default=None, alias="trainingConfig")
    project_id: Optional[str] = Field(default=None, alias="projectId")
    notes: Optional[str] = None
    created_at: datetime = Field(alias="createdAt")

    class Config:
        populate_by_name = True


class Alert(BaseModel):
    """A personality drift alert."""

    id: str
    org_id: str = Field(alias="orgId")
    monitor_id: str = Field(alias="monitorId")
    monitor_name: Optional[str] = Field(default=None, alias="monitorName")
    session_id: Optional[str] = Field(default=None, alias="sessionId")
    type: Literal["drift", "anomaly", "threshold"]
    severity: Literal["low", "medium", "high", "critical"]
    message: str
    details: Optional[Dict[str, Any]] = None
    acknowledged: bool
    acknowledged_at: Optional[datetime] = Field(default=None, alias="acknowledgedAt")
    acknowledged_by: Optional[str] = Field(default=None, alias="acknowledgedBy")
    created_at: datetime = Field(alias="createdAt")

    class Config:
        populate_by_name = True


class Session(BaseModel):
    """A captured LLM session."""

    id: str
    org_id: str = Field(alias="orgId")
    monitor_id: str = Field(alias="monitorId")
    monitor_name: Optional[str] = Field(default=None, alias="monitorName")
    provider: Optional[str] = None
    model: Optional[str] = None
    input_messages: Optional[List[Message]] = Field(default=None, alias="inputMessages")
    response_content: Optional[str] = Field(default=None, alias="responseContent")
    scores: PersonalityScores
    confidence: Optional[PersonalityScores] = None
    drift: Optional[float] = None
    drift_details: Optional[Dict[str, float]] = Field(default=None, alias="driftDetails")
    flagged: bool
    flag_reason: Optional[str] = Field(default=None, alias="flagReason")
    latency_ms: Optional[int] = Field(default=None, alias="latencyMs")
    token_count: Optional[int] = Field(default=None, alias="tokenCount")
    created_at: datetime = Field(alias="createdAt")

    class Config:
        populate_by_name = True


class ApiKey(BaseModel):
    """An API key."""

    id: str
    org_id: str = Field(alias="orgId")
    name: str
    key_prefix: str = Field(alias="keyPrefix")
    scopes: List[str]
    last_used_at: Optional[datetime] = Field(default=None, alias="lastUsedAt")
    expires_at: Optional[datetime] = Field(default=None, alias="expiresAt")
    created_at: datetime = Field(alias="createdAt")

    class Config:
        populate_by_name = True
