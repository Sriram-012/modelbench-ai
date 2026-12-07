"""Unit tests for deterministic weighted recommendation scoring."""
from __future__ import annotations

from app.scoring import CandidateMetric, compute_all_recommendations, compute_mode_recommendation


def test_scoring_all_four_modes_distinct_winners():
    candidates = [
        CandidateMetric(
            model_id="quality-king",
            model_name="Quality King",
            succeeded=True,
            latency_ms=4200.0,
            estimated_cost_usd=0.0020,
            quality_score=9.4,
        ),
        CandidateMetric(
            model_id="speed-king",
            model_name="Speed King",
            succeeded=True,
            latency_ms=900.0,
            estimated_cost_usd=0.0012,
            quality_score=7.8,
        ),
        CandidateMetric(
            model_id="cost-king",
            model_name="Cost King",
            succeeded=True,
            latency_ms=2600.0,
            estimated_cost_usd=0.0002,
            quality_score=7.5,
        ),
    ]
    recs = compute_all_recommendations(candidates)
    assert recs["best_quality"].recommended_model_id == "quality-king"
    assert recs["fastest_generation"].recommended_model_id == "speed-king"
    assert recs["lowest_cost"].recommended_model_id == "cost-king"
    assert recs["balanced_performance"].recommended_model_id in {"quality-king", "speed-king", "cost-king"}
    assert len(recs["balanced_performance"].rankings) == 3


def test_excludes_failed_models():
    candidates = [
        CandidateMetric("m1", "Model 1", succeeded=False, latency_ms=500.0, estimated_cost_usd=0.0001, quality_score=9.9),
        CandidateMetric("m2", "Model 2", succeeded=True, latency_ms=2000.0, estimated_cost_usd=0.001, quality_score=7.5),
    ]
    rec = compute_mode_recommendation(candidates, "best_quality")
    assert rec.recommended_model_id == "m2"
    assert rec.excluded_failed_models == ["m1"]
    assert len(rec.rankings) == 1


def test_all_failed_returns_no_recommendation():
    candidates = [
        CandidateMetric("m1", "Model 1", succeeded=False, latency_ms=None, estimated_cost_usd=0.0, quality_score=None),
        CandidateMetric("m2", "Model 2", succeeded=False, latency_ms=None, estimated_cost_usd=0.0, quality_score=None),
    ]
    rec = compute_mode_recommendation(candidates, "balanced_performance")
    assert rec.recommended_model_id is None
    assert rec.rankings == []
    assert set(rec.excluded_failed_models) == {"m1", "m2"}


def test_equal_values_and_tie_handling():
    candidates = [
        CandidateMetric("m-b", "Model B", succeeded=True, latency_ms=1500.0, estimated_cost_usd=0.0005, quality_score=8.0),
        CandidateMetric("m-a", "Model A", succeeded=True, latency_ms=1500.0, estimated_cost_usd=0.0005, quality_score=8.0),
    ]
    rec = compute_mode_recommendation(candidates, "balanced_performance")
    assert rec.is_tie is True
    assert set(rec.tied_model_ids) == {"m-a", "m-b"}
    assert rec.recommended_model_id == "m-a"  # deterministic lexicographical tie-breaker
    assert rec.rankings[0].weighted_score == 1.0


def test_missing_quality_redistributes_weights():
    candidates = [
        CandidateMetric("m1", "Model 1", succeeded=True, latency_ms=1000.0, estimated_cost_usd=0.0005, quality_score=None),
        CandidateMetric("m2", "Model 2", succeeded=True, latency_ms=3000.0, estimated_cost_usd=0.0010, quality_score=8.5),
    ]
    rec = compute_mode_recommendation(candidates, "balanced_performance")
    assert rec.weights_used["quality"] == 0.0
    assert abs((rec.weights_used["latency"] + rec.weights_used["cost"]) - 1.0) < 1e-3
    assert rec.recommended_model_id == "m1"
    assert "redistributed" in rec.explanation.lower()
