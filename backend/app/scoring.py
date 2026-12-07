"""Deterministic normalized weighted recommendation engine for ModelBench AI."""
from __future__ import annotations

from dataclasses import dataclass

from .schemas import ModeRecommendationSchema, ModelScoreBreakdown, PriorityMode

TIE_EPSILON = 1e-4

MODE_LABELS: dict[PriorityMode, str] = {
    "best_quality": "Best Quality",
    "fastest_generation": "Fastest Generation",
    "lowest_cost": "Lowest Cost",
    "balanced_performance": "Balanced Performance",
}

MODE_WEIGHTS: dict[PriorityMode, dict[str, float]] = {
    "best_quality": {"quality": 0.75, "latency": 0.15, "cost": 0.10},
    "fastest_generation": {"quality": 0.20, "latency": 0.70, "cost": 0.10},
    "lowest_cost": {"quality": 0.20, "latency": 0.10, "cost": 0.70},
    "balanced_performance": {"quality": 0.50, "latency": 0.25, "cost": 0.25},
}


@dataclass(frozen=True)
class CandidateMetric:
    model_id: str
    model_name: str
    succeeded: bool
    latency_ms: float | None
    estimated_cost_usd: float
    quality_score: float | None  # 1.0 - 10.0 when evaluated, else None


def _normalize_higher_is_better(values: list[float]) -> list[float]:
    min_v = min(values)
    max_v = max(values)
    if abs(max_v - min_v) < 1e-9:
        return [1.0 for _ in values]
    return [(v - min_v) / (max_v - min_v) for v in values]


def _normalize_lower_is_better(values: list[float]) -> list[float]:
    min_v = min(values)
    max_v = max(values)
    if abs(max_v - min_v) < 1e-9:
        return [1.0 for _ in values]
    return [(max_v - v) / (max_v - min_v) for v in values]


def compute_mode_recommendation(
    candidates: list[CandidateMetric],
    mode: PriorityMode,
) -> ModeRecommendationSchema:
    label = MODE_LABELS[mode]
    base_weights = MODE_WEIGHTS[mode]

    failed = [c.model_id for c in candidates if not c.succeeded or c.latency_ms is None]
    eligible = [c for c in candidates if c.succeeded and c.latency_ms is not None]

    if not eligible:
        return ModeRecommendationSchema(
            mode=mode,
            mode_label=label,
            recommended_model_id=None,
            recommended_model_name=None,
            is_tie=False,
            tied_model_ids=[],
            weights_used=base_weights,
            explanation=(
                "No model can be recommended because all selected models failed to generate an image."
            ),
            excluded_failed_models=failed,
            rankings=[],
        )

    all_have_quality = all(c.quality_score is not None for c in eligible)
    if all_have_quality:
        weights = dict(base_weights)
        norm_quality = _normalize_higher_is_better([float(c.quality_score) for c in eligible])
        quality_note = ""
    else:
        # Redistribute quality weight proportionally across latency and cost when quality is missing
        non_q_total = base_weights["latency"] + base_weights["cost"]
        weights = {
            "quality": 0.0,
            "latency": round(base_weights["latency"] / non_q_total, 4),
            "cost": round(base_weights["cost"] / non_q_total, 4),
        }
        norm_quality = [None for _ in eligible]
        quality_note = (
            " Quality evaluation scores were unavailable for one or more models, "
            "so weights were redistributed across measured latency and estimated cost."
        )

    norm_latency = _normalize_lower_is_better([float(c.latency_ms) for c in eligible])
    norm_cost = _normalize_lower_is_better([float(c.estimated_cost_usd) for c in eligible])

    breakdowns: list[ModelScoreBreakdown] = []
    for idx, c in enumerate(eligible):
        nq = norm_quality[idx]
        nl = norm_latency[idx]
        nc = norm_cost[idx]
        weighted = (
            (weights["quality"] * (nq if nq is not None else 0.0))
            + (weights["latency"] * nl)
            + (weights["cost"] * nc)
        )
        breakdowns.append(
            ModelScoreBreakdown(
                model_id=c.model_id,
                model_name=c.model_name,
                weighted_score=round(weighted, 4),
                normalized_quality=round(nq, 4) if nq is not None else None,
                normalized_latency=round(nl, 4),
                normalized_cost=round(nc, 4),
                raw_quality=round(c.quality_score, 2) if c.quality_score is not None else None,
                raw_latency_ms=round(float(c.latency_ms), 1),
                raw_estimated_cost_usd=round(float(c.estimated_cost_usd), 6),
            )
        )

    # Deterministic sorting: highest weighted score, then highest quality, then lowest latency, then lowest cost, then model_id
    breakdowns.sort(
        key=lambda b: (
            -b.weighted_score,
            -(b.raw_quality if b.raw_quality is not None else -1.0),
            b.raw_latency_ms,
            b.raw_estimated_cost_usd,
            b.model_id,
        )
    )

    top = breakdowns[0]
    tied = [b.model_id for b in breakdowns if abs(b.weighted_score - top.weighted_score) <= TIE_EPSILON]
    is_tie = len(tied) > 1

    parts: list[str] = []
    if is_tie:
        parts.append(
            f"Tie detected under {label} (weighted score {top.weighted_score:.3f}) between "
            f"{', '.join(tied)}; {top.model_name} selected via deterministic tie-breaker "
            f"(quality, then lower latency, then lower estimated cost)."
        )
    else:
        quality_clause = (
            f"quality {top.raw_quality:.2f}/10, " if top.raw_quality is not None else ""
        )
        parts.append(
            f"{top.model_name} ranked first for {label} with a normalized weighted score of "
            f"{top.weighted_score:.3f} ({quality_clause}latency {top.raw_latency_ms:.0f} ms, "
            f"estimated cost ${top.raw_estimated_cost_usd:.4f})."
        )

    if failed:
        parts.append(f"Excluded failed model(s) from ranking: {', '.join(failed)}.")
    if quality_note:
        parts.append(quality_note.strip())

    return ModeRecommendationSchema(
        mode=mode,
        mode_label=label,
        recommended_model_id=top.model_id,
        recommended_model_name=top.model_name,
        is_tie=is_tie,
        tied_model_ids=tied if is_tie else [],
        weights_used=weights,
        explanation=" ".join(parts),
        excluded_failed_models=failed,
        rankings=breakdowns,
    )


def compute_all_recommendations(
    candidates: list[CandidateMetric],
) -> dict[str, ModeRecommendationSchema]:
    modes: list[PriorityMode] = [
        "best_quality",
        "fastest_generation",
        "lowest_cost",
        "balanced_performance",
    ]
    return {m: compute_mode_recommendation(candidates, m) for m in modes}
