"""FastAPI application entry point for ModelBench AI."""
from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from .config import Settings, get_settings
from .db import get_db, init_db
from .models_registry import list_models
from .schemas import (
    BenchmarkCreateRequest,
    BenchmarkRunSchema,
    BenchmarkSummarySchema,
    ManualEvaluationRequest,
    ModelInfoSchema,
    OverviewStatsResponse,
    ProviderHealthResponse,
)
from .security import enforce_daily_call_limit, get_client_ip, rate_limiter, verify_access_token
from .service import BenchmarkService


def create_app(settings: Settings | None = None, service: BenchmarkService | None = None) -> FastAPI:
    cfg = settings or get_settings()
    svc = service or BenchmarkService(cfg)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db()
        yield

    app = FastAPI(
        title="ModelBench AI API",
        version="1.0.0",
        description="Intelligent AI Model Benchmarking and Evaluation Platform",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origin_list() or ["http://localhost:3000"],
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "X-Access-Token", "Authorization"],
    )

    @app.get("/health")
    async def health():
        return {
            "status": "ok",
            "service": "modelbench-ai-api",
            "env": cfg.app_env,
        }

    @app.get("/api/auth/status")
    async def auth_status():
        return {
            "live_generation_protected": cfg.is_auth_required(),
            "mode": "protected_live_with_public_demo" if cfg.is_auth_required() else "open_live",
        }

    @app.post("/api/auth/verify")
    async def auth_verify(request: Request):
        verify_access_token(request, cfg)
        return {"authenticated": True}

    @app.get("/api/models", response_model=list[ModelInfoSchema])
    async def get_models():
        return [
            ModelInfoSchema(
                id=m.id,
                display_name=m.display_name,
                provider=m.provider,
                provider_model_id=m.provider_model_id,
                default_params=m.default_params,
                parameter_disclosure=m.parameter_disclosure,
                estimated_cost_usd=m.estimated_cost_usd,
                cost_basis=m.cost_basis,
                tier=m.tier,
            )
            for m in list_models()
        ]

    @app.get("/api/providers/health", response_model=ProviderHealthResponse)
    async def providers_health(db: Session = Depends(get_db)):
        return await svc.get_provider_health(db)

    @app.get("/api/overview", response_model=OverviewStatsResponse)
    async def overview(db: Session = Depends(get_db)):
        return svc.get_overview_stats(db)

    @app.get("/api/benchmarks", response_model=list[BenchmarkSummarySchema])
    async def list_benchmarks(limit: int = 50, db: Session = Depends(get_db)):
        bounded = max(1, min(limit, 100))
        return svc.list_runs(db, limit=bounded)

    @app.post("/api/benchmarks", response_model=BenchmarkRunSchema)
    async def create_benchmark(
        payload: BenchmarkCreateRequest,
        request: Request,
        db: Session = Depends(get_db),
    ):
        verify_access_token(request, cfg)
        rate_limiter.check(get_client_ip(request), cfg.rate_limit_per_minute)
        planned_calls = len(payload.model_ids) * (2 if payload.run_ai_evaluation else 1)
        enforce_daily_call_limit(db, cfg, planned_calls=planned_calls)
        return await svc.execute_benchmark(db, payload)

    @app.get("/api/benchmarks/{run_id}", response_model=BenchmarkRunSchema)
    async def get_benchmark(run_id: str, db: Session = Depends(get_db)):
        return svc.get_run(db, run_id)

    @app.post("/api/benchmarks/{run_id}/manual-eval", response_model=BenchmarkRunSchema)
    async def submit_manual_eval(
        run_id: str,
        payload: ManualEvaluationRequest,
        request: Request,
        db: Session = Depends(get_db),
    ):
        verify_access_token(request, cfg)
        return svc.submit_manual_evaluation(db, run_id, payload)

    @app.get("/api/benchmarks/{run_id}/export.csv")
    async def export_benchmark_csv(run_id: str, db: Session = Depends(get_db)):
        csv_text = svc.export_run_csv(db, run_id)
        return PlainTextResponse(
            content=csv_text,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="modelbench-{run_id[:8]}.csv"'},
        )

    return app


app = create_app()
