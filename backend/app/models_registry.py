"""Registry of supported free-tier Cloudflare Workers AI image generation models."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ModelSpec:
    id: str
    display_name: str
    provider: str
    provider_model_id: str
    request_format: str  # "json_flux" | "multipart_flux2" | "json_sdxl"
    default_params: dict[str, int | float | str]
    parameter_disclosure: str
    estimated_cost_usd: float
    cost_basis: str
    tier: str = "free"
    enabled: bool = True


MODEL_REGISTRY: dict[str, ModelSpec] = {
    "cf-flux-1-schnell": ModelSpec(
        id="cf-flux-1-schnell",
        display_name="FLUX.1 Schnell",
        provider="cloudflare",
        provider_model_id="@cf/black-forest-labs/flux-1-schnell",
        request_format="json_flux",
        default_params={"steps": 4},
        parameter_disclosure=(
            "Runs with steps=4 using model default output dimensions; "
            "Cloudflare Workers AI does not accept custom width/height for flux-1-schnell."
        ),
        estimated_cost_usd=0.0005,
        cost_basis=(
            "Estimated unit equivalent (~45 neurons at $0.011/1k post-free-tier rate); "
            "actual billed cost is $0.00 within Cloudflare 10,000 free daily neurons."
        ),
    ),
    "cf-flux-2-klein-4b": ModelSpec(
        id="cf-flux-2-klein-4b",
        display_name="FLUX.2 Klein 4B",
        provider="cloudflare",
        provider_model_id="@cf/black-forest-labs/flux-2-klein-4b",
        request_format="multipart_flux2",
        default_params={"width": 1024, "height": 1024},
        parameter_disclosure=(
            "Runs via multipart/form-data at 1024x1024 using provider default step schedule; "
            "explicit step count is managed internally by the model."
        ),
        estimated_cost_usd=0.0011,
        cost_basis=(
            "Estimated unit equivalent (~100 neurons at $0.011/1k post-free-tier rate); "
            "actual billed cost is $0.00 within Cloudflare 10,000 free daily neurons."
        ),
    ),
}


def list_models() -> list[ModelSpec]:
    return [m for m in MODEL_REGISTRY.values() if m.enabled]


def get_model(model_id: str) -> ModelSpec | None:
    spec = MODEL_REGISTRY.get(model_id)
    if spec and spec.enabled:
        return spec
    return None
