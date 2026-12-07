"""API integration tests covering execution, failure handling, manual eval, CSV, auth, and rate limiting."""
from __future__ import annotations

import io
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.config import Settings
from app.db import Base, get_db
from app.main import create_app
from app.providers.cloudflare import AttemptRecord, GenerationOutcome
from app.providers.gemini_eval import EvaluationOutcome, StructuredEvalPayload
from app.security import rate_limiter
from app.service import BenchmarkService


def _fake_jpeg() -> bytes:
    img = Image.new("RGB", (128, 128), color=(45, 75, 110))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


class StubCloudflareProvider:
    def __init__(self, fail_model_id: str | None = None):
        self.fail_model_id = fail_model_id

    def is_configured(self) -> bool:
        return True

    async def check_health(self):
        return "healthy", "Stub Cloudflare OK"

    async def generate(self, spec, prompt: str) -> GenerationOutcome:
        if spec.id == self.fail_model_id:
            return GenerationOutcome(
                succeeded=False,
                latency_ms=420.0,
                attempts=[AttemptRecord(attempt=1, success=False, latency_ms=420.0, error_message="Simulated failure")],
                error_message="Simulated failure",
            )
        lat = 1200.0 if spec.id == "cf-flux-1-schnell" else 2400.0
        return GenerationOutcome(
            succeeded=True,
            latency_ms=lat,
            attempts=[AttemptRecord(attempt=1, success=True, latency_ms=lat)],
            image_bytes=_fake_jpeg(),
            image_mime="image/jpeg",
            image_width=128,
            image_height=128,
        )


class StubGeminiEvaluator:
    def __init__(self, fail: bool = False):
        self.fail = fail

    def is_configured(self) -> bool:
        return True

    async def check_health(self):
        return "healthy", "Stub Gemini OK"

    async def evaluate_image(self, prompt: str, image_bytes: bytes, image_mime: str) -> EvaluationOutcome:
        if self.fail:
            return EvaluationOutcome(
                succeeded=False,
                latency_ms=110.0,
                model_used="gemini-2.5-flash",
                error_message="Gemini evaluation quota exhausted.",
            )
        return EvaluationOutcome(
            succeeded=True,
            latency_ms=350.0,
            model_used="gemini-2.5-flash",
            payload=StructuredEvalPayload(
                prompt_adherence=8.8,
                visual_quality=8.4,
                photorealism=8.2,
                product_presentation=8.9,
                visual_artifacts=9.0,
                summary="Accurate studio rendering with clean geometry.",
                strengths=["Clean lighting"],
                weaknesses=["Slight shadow softness"],
            ),
        )


def _build_test_client(
    tmp_path: Path,
    *,
    access_token: str = "",
    rate_limit: int = 10,
    fail_model_id: str | None = None,
    fail_eval: bool = False,
) -> TestClient:
    rate_limiter.reset()
    db_path = tmp_path / "test.db"
    engine = create_engine(f"sqlite:///{db_path}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    cfg = Settings(
        app_env="test",
        database_url=f"sqlite:///{db_path}",
        app_access_token=access_token,
        rate_limit_per_minute=rate_limit,
        daily_provider_call_limit=50,
    )
    svc = BenchmarkService(
        cfg,
        cf_provider=StubCloudflareProvider(fail_model_id=fail_model_id),
        gemini_evaluator=StubGeminiEvaluator(fail=fail_eval),
    )
    app = create_app(settings=cfg, service=svc)

    def override_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    return TestClient(app)


def test_full_benchmark_lifecycle_and_csv_export(tmp_path: Path):
    client = _build_test_client(tmp_path)
    assert client.get("/health").status_code == 200
    assert len(client.get("/api/models").json()) >= 2

    resp = client.post(
        "/api/benchmarks",
        json={
            "prompt": "Minimalist brushed titanium watch on dark slate surface, studio macro lighting",
            "model_ids": ["cf-flux-1-schnell", "cf-flux-2-klein-4b"],
            "priority_mode": "balanced_performance",
            "run_ai_evaluation": True,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "completed"
    assert len(data["executions"]) == 2
    assert data["recommended_model_id"] in {"cf-flux-1-schnell", "cf-flux-2-klein-4b"}
    assert set(data["recommendations"].keys()) == {
        "best_quality",
        "fastest_generation",
        "lowest_cost",
        "balanced_performance",
    }

    csv_resp = client.get(f"/api/benchmarks/{data['id']}/export.csv")
    assert csv_resp.status_code == 200
    assert "prompt_adherence" in csv_resp.text
    assert "cf-flux-1-schnell" in csv_resp.text

    overview = client.get("/api/overview").json()
    assert overview["total_benchmarks"] == 1
    assert overview["succeeded_executions"] == 2


def test_partial_failure_and_manual_eval_fallback(tmp_path: Path):
    client = _build_test_client(tmp_path, fail_model_id="cf-flux-2-klein-4b", fail_eval=True)
    resp = client.post(
        "/api/benchmarks",
        json={
            "prompt": "Ceramic espresso cup on oak table",
            "model_ids": ["cf-flux-1-schnell", "cf-flux-2-klein-4b"],
            "priority_mode": "best_quality",
            "run_ai_evaluation": True,
        },
    )
    assert resp.status_code == 200
    run = resp.json()
    assert run["status"] == "partial"
    assert run["recommended_model_id"] == "cf-flux-1-schnell"
    succ_ex = next(e for e in run["executions"] if e["status"] == "succeeded")
    assert succ_ex["evaluation"]["status"] == "manual_required"
    assert succ_ex["evaluation"]["overall_score"] is None

    # Submit manual evaluation
    manual_resp = client.post(
        f"/api/benchmarks/{run['id']}/manual-eval",
        json={
            "execution_id": succ_ex["id"],
            "prompt_adherence": 9.0,
            "visual_quality": 8.5,
            "photorealism": 8.0,
            "product_presentation": 9.0,
            "visual_artifacts": 9.5,
            "summary": "Verified manually.",
        },
    )
    assert manual_resp.status_code == 200
    updated = manual_resp.json()
    updated_ex = next(e for e in updated["executions"] if e["id"] == succ_ex["id"])
    assert updated_ex["evaluation"]["evaluator_type"] == "manual_human"
    assert updated_ex["evaluation"]["overall_score"] == 8.8


def test_access_token_protection_and_rate_limiting(tmp_path: Path):
    client = _build_test_client(tmp_path, access_token="secret-demo-token", rate_limit=1)
    payload = {
        "prompt": "Glass perfume bottle on travertine plinth",
        "model_ids": ["cf-flux-1-schnell", "cf-flux-2-klein-4b"],
        "priority_mode": "fastest_generation",
        "run_ai_evaluation": False,
    }
    unauth = client.post("/api/benchmarks", json=payload)
    assert unauth.status_code == 401

    first = client.post("/api/benchmarks", json=payload, headers={"X-Access-Token": "secret-demo-token"})
    assert first.status_code == 200

    second = client.post("/api/benchmarks", json=payload, headers={"X-Access-Token": "secret-demo-token"})
    assert second.status_code == 429
