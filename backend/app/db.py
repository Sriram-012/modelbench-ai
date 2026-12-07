"""SQLAlchemy database models, session management, and genuine demo seed loader."""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Session, relationship, sessionmaker

from .config import get_settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    pass


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class BenchmarkRun(Base):
    __tablename__ = "benchmark_runs"

    id = Column(String(36), primary_key=True)
    prompt = Column(Text, nullable=False)
    priority_mode = Column(String(32), nullable=False, default="balanced_performance")
    status = Column(String(24), nullable=False, default="completed")
    is_demo_seed = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    total_latency_ms = Column(Float, nullable=True)
    recommended_model_id = Column(String(64), nullable=True)
    recommendation_json = Column(Text, nullable=True)

    executions = relationship(
        "ModelExecution",
        back_populates="run",
        cascade="all, delete-orphan",
        order_by="ModelExecution.id",
    )


class ModelExecution(Base):
    __tablename__ = "model_executions"

    id = Column(String(36), primary_key=True)
    run_id = Column(String(36), ForeignKey("benchmark_runs.id", ondelete="CASCADE"), nullable=False, index=True)
    model_id = Column(String(64), nullable=False, index=True)
    model_name = Column(String(128), nullable=False)
    provider = Column(String(32), nullable=False)
    provider_model_id = Column(String(128), nullable=False)
    status = Column(String(24), nullable=False)  # "succeeded" | "failed"
    latency_ms = Column(Float, nullable=True)
    estimated_cost_usd = Column(Float, nullable=False, default=0.0)
    cost_basis = Column(Text, nullable=False, default="")
    parameters_json = Column(Text, nullable=False, default="{}")
    parameter_disclosure = Column(Text, nullable=False, default="")
    attempts = Column(Integer, nullable=False, default=1)
    error_message = Column(Text, nullable=True)
    image_data_uri = Column(Text, nullable=True)
    image_mime = Column(String(32), nullable=True)
    image_width = Column(Integer, nullable=True)
    image_height = Column(Integer, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    run = relationship("BenchmarkRun", back_populates="executions")
    evaluation = relationship(
        "EvaluationRecord",
        back_populates="execution",
        uselist=False,
        cascade="all, delete-orphan",
    )


class EvaluationRecord(Base):
    __tablename__ = "evaluation_records"

    id = Column(String(36), primary_key=True)
    execution_id = Column(
        String(36),
        ForeignKey("model_executions.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    status = Column(String(32), nullable=False)  # "completed" | "manual_required" | "skipped"
    evaluator_type = Column(String(32), nullable=False, default="ai_assisted_subjective")  # or "manual_human"
    evaluator_model = Column(String(64), nullable=True)
    prompt_adherence = Column(Float, nullable=True)
    visual_quality = Column(Float, nullable=True)
    photorealism = Column(Float, nullable=True)
    product_presentation = Column(Float, nullable=True)
    visual_artifacts = Column(Float, nullable=True)
    overall_score = Column(Float, nullable=True)
    summary = Column(Text, nullable=True)
    strengths_json = Column(Text, nullable=False, default="[]")
    weaknesses_json = Column(Text, nullable=False, default="[]")
    error_message = Column(Text, nullable=True)
    eval_latency_ms = Column(Float, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    execution = relationship("ModelExecution", back_populates="evaluation")


class ProviderCallLog(Base):
    __tablename__ = "provider_call_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    provider = Column(String(32), nullable=False, index=True)
    model_id = Column(String(128), nullable=False)
    operation = Column(String(32), nullable=False)  # "generate" | "evaluate"
    attempt = Column(Integer, nullable=False, default=1)
    success = Column(Boolean, nullable=False)
    latency_ms = Column(Float, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, index=True)


_engine = None
_SessionLocal = None


def get_engine(database_url: str | None = None):
    global _engine, _SessionLocal
    if database_url is not None:
        connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
        return create_engine(database_url, connect_args=connect_args, future=True)
    if _engine is None:
        url = get_settings().database_url
        connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
        _engine = create_engine(url, connect_args=connect_args, future=True)
        _SessionLocal = sessionmaker(bind=_engine, autoflush=False, autocommit=False, expire_on_commit=False)
    return _engine


def get_session_factory(database_url: str | None = None):
    if database_url is not None:
        eng = get_engine(database_url)
        Base.metadata.create_all(bind=eng)
        return sessionmaker(bind=eng, autoflush=False, autocommit=False, expire_on_commit=False)
    get_engine()
    return _SessionLocal


def init_db() -> None:
    eng = get_engine()
    Base.metadata.create_all(bind=eng)
    _seed_demo_if_empty()


def get_db():
    factory = get_session_factory()
    db: Session = factory()
    try:
        yield db
    finally:
        db.close()


def _seed_demo_if_empty() -> None:
    """Load genuine saved benchmark run from app/demo_seed.json when DB has zero runs."""
    seed_path = Path(__file__).parent / "demo_seed.json"
    if not seed_path.exists():
        return
    factory = get_session_factory()
    with factory() as db:
        if db.query(BenchmarkRun).count() > 0:
            return
        try:
            payload = json.loads(seed_path.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            logger.warning("Failed to read demo_seed.json: %s", exc)
            return

        runs = payload if isinstance(payload, list) else [payload]
        for run_data in runs:
            run = BenchmarkRun(
                id=run_data["id"],
                prompt=run_data["prompt"],
                priority_mode=run_data.get("priority_mode", "balanced_performance"),
                status=run_data.get("status", "completed"),
                is_demo_seed=True,
                created_at=datetime.fromisoformat(run_data["created_at"]),
                total_latency_ms=run_data.get("total_latency_ms"),
                recommended_model_id=run_data.get("recommended_model_id"),
                recommendation_json=json.dumps(run_data.get("recommendations", {})),
            )
            db.add(run)
            for ex_data in run_data.get("executions", []):
                ex = ModelExecution(
                    id=ex_data["id"],
                    run_id=run.id,
                    model_id=ex_data["model_id"],
                    model_name=ex_data["model_name"],
                    provider=ex_data["provider"],
                    provider_model_id=ex_data["provider_model_id"],
                    status=ex_data["status"],
                    latency_ms=ex_data.get("latency_ms"),
                    estimated_cost_usd=ex_data.get("estimated_cost_usd", 0.0),
                    cost_basis=ex_data.get("cost_basis", ""),
                    parameters_json=json.dumps(ex_data.get("parameters", {})),
                    parameter_disclosure=ex_data.get("parameter_disclosure", ""),
                    attempts=ex_data.get("attempts", 1),
                    error_message=ex_data.get("error_message"),
                    image_data_uri=ex_data.get("image_data_uri"),
                    image_mime=ex_data.get("image_mime"),
                    image_width=ex_data.get("image_width"),
                    image_height=ex_data.get("image_height"),
                    created_at=datetime.fromisoformat(ex_data["created_at"]),
                )
                db.add(ex)
                ev_data = ex_data.get("evaluation")
                if ev_data:
                    ev = EvaluationRecord(
                        id=ev_data["id"],
                        execution_id=ex.id,
                        status=ev_data["status"],
                        evaluator_type=ev_data.get("evaluator_type", "ai_assisted_subjective"),
                        evaluator_model=ev_data.get("evaluator_model"),
                        prompt_adherence=ev_data.get("prompt_adherence"),
                        visual_quality=ev_data.get("visual_quality"),
                        photorealism=ev_data.get("photorealism"),
                        product_presentation=ev_data.get("product_presentation"),
                        visual_artifacts=ev_data.get("visual_artifacts"),
                        overall_score=ev_data.get("overall_score"),
                        summary=ev_data.get("summary"),
                        strengths_json=json.dumps(ev_data.get("strengths", [])),
                        weaknesses_json=json.dumps(ev_data.get("weaknesses", [])),
                        error_message=ev_data.get("error_message"),
                        eval_latency_ms=ev_data.get("eval_latency_ms"),
                        created_at=datetime.fromisoformat(ev_data["created_at"]),
                    )
                    db.add(ev)
        db.commit()
        logger.info("Seeded %d genuine saved benchmark run(s) from demo_seed.json", len(runs))
