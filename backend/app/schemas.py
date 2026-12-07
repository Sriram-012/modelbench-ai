"""Pydantic API schemas for ModelBench AI."""
from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


PriorityMode = Literal[
    "best_quality",
    "fastest_generation",
    "lowest_cost",
    "balanced_performance",
]


class ModelInfoSchema(BaseModel):
    id: str
    display_name: str
    provider: str
    provider_model_id: str
    default_params: dict[str, int | float | str]
    parameter_disclosure: str
    estimated_cost_usd: float
    cost_basis: str
    tier: str


class BenchmarkCreateRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=1500)
    model_ids: list[str] = Field(..., min_length=2, max_length=3)
    priority_mode: PriorityMode = "balanced_performance"
    run_ai_evaluation: bool = True

    @field_validator("prompt")
    @classmethod
    def strip_prompt(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 3:
            raise ValueError("Prompt must be at least 3 characters after trimming.")
        return cleaned

    @field_validator("model_ids")
    @classmethod
    def unique_models(cls, v: list[str]) -> list[str]:
        deduped = list(dict.fromkeys(v))
        if len(deduped) < 2:
            raise ValueError("Select at least two distinct models for comparison.")
        return deduped


class ManualEvaluationRequest(BaseModel):
    execution_id: str
    prompt_adherence: float = Field(..., ge=1.0, le=10.0)
    visual_quality: float = Field(..., ge=1.0, le=10.0)
    photorealism: float = Field(..., ge=1.0, le=10.0)
    product_presentation: float = Field(..., ge=1.0, le=10.0)
    visual_artifacts: float = Field(..., ge=1.0, le=10.0)
    summary: str = Field(default="Manual human evaluation submitted.", max_length=600)


class EvaluationSchema(BaseModel):
    id: str
    status: str
    evaluator_type: str
    evaluator_model: str | None = None
    disclaimer: str
    prompt_adherence: float | None = None
    visual_quality: float | None = None
    photorealism: float | None = None
    product_presentation: float | None = None
    visual_artifacts: float | None = None
    overall_score: float | None = None
    summary: str | None = None
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    error_message: str | None = None
    eval_latency_ms: float | None = None
    created_at: str


class ModelExecutionSchema(BaseModel):
    id: str
    model_id: str
    model_name: str
    provider: str
    provider_model_id: str
    status: str
    latency_ms: float | None = None
    estimated_cost_usd: float
    cost_basis: str
    parameters: dict[str, int | float | str] = Field(default_factory=dict)
    parameter_disclosure: str
    attempts: int
    error_message: str | None = None
    image_data_uri: str | None = None
    image_mime: str | None = None
    image_width: int | None = None
    image_height: int | None = None
    created_at: str
    evaluation: EvaluationSchema | None = None


class ModelScoreBreakdown(BaseModel):
    model_id: str
    model_name: str
    weighted_score: float
    normalized_quality: float | None
    normalized_latency: float
    normalized_cost: float
    raw_quality: float | None
    raw_latency_ms: float
    raw_estimated_cost_usd: float


class ModeRecommendationSchema(BaseModel):
    mode: PriorityMode
    mode_label: str
    recommended_model_id: str | None = None
    recommended_model_name: str | None = None
    is_tie: bool = False
    tied_model_ids: list[str] = Field(default_factory=list)
    weights_used: dict[str, float] = Field(default_factory=dict)
    explanation: str
    excluded_failed_models: list[str] = Field(default_factory=list)
    rankings: list[ModelScoreBreakdown] = Field(default_factory=list)


class BenchmarkRunSchema(BaseModel):
    id: str
    prompt: str
    priority_mode: PriorityMode
    status: str
    is_demo_seed: bool
    created_at: str
    total_latency_ms: float | None = None
    recommended_model_id: str | None = None
    recommendations: dict[str, ModeRecommendationSchema] = Field(default_factory=dict)
    executions: list[ModelExecutionSchema] = Field(default_factory=list)


class BenchmarkSummarySchema(BaseModel):
    id: str
    prompt: str
    priority_mode: PriorityMode
    status: str
    is_demo_seed: bool
    created_at: str
    total_latency_ms: float | None = None
    recommended_model_id: str | None = None
    model_count: int
    succeeded_count: int
    failed_count: int


class ProviderHealthItem(BaseModel):
    provider: str
    role: str
    configured: bool
    status: str  # "healthy" | "degraded" | "unconfigured"
    detail: str
    calls_today: int
    failures_today: int
    last_checked_at: str


class ProviderHealthResponse(BaseModel):
    providers: list[ProviderHealthItem]
    daily_call_limit: int
    daily_calls_used: int
    paid_providers_disabled: bool = True
    storage_note: str


class ModelAggregateStats(BaseModel):
    model_id: str
    model_name: str
    sample_size: int
    succeeded_count: int
    failed_count: int
    success_rate_pct: float | None
    reliability_note: str
    avg_latency_ms: float | None
    avg_quality_score: float | None
    avg_estimated_cost_usd: float | None


class OverviewStatsResponse(BaseModel):
    total_benchmarks: int
    total_model_executions: int
    succeeded_executions: int
    failed_executions: int
    evaluated_executions: int
    avg_latency_ms: float | None
    total_estimated_cost_usd: float
    model_stats: list[ModelAggregateStats]
    recent_runs: list[BenchmarkSummarySchema]
    methodology_note: str
