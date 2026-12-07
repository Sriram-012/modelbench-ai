"""Unit tests for Cloudflare provider parsing/retries and Gemini evaluation schema validation."""
from __future__ import annotations

import base64
import io

import httpx
import pytest
from PIL import Image
from pydantic import ValidationError

from app.models_registry import get_model
from app.providers.cloudflare import CloudflareImageProvider
from app.providers.gemini_eval import StructuredEvalPayload


def _make_png_bytes() -> bytes:
    img = Image.new("RGB", (64, 64), color=(30, 60, 90))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_structured_eval_payload_validation():
    valid = StructuredEvalPayload(
        prompt_adherence=8.5,
        visual_quality=8.0,
        photorealism=7.5,
        product_presentation=9.0,
        visual_artifacts=8.5,
        summary="Sharp studio lighting with accurate subject framing.",
        strengths=["Clean edges", "Accurate reflections"],
        weaknesses=["Minor background softness"],
    )
    assert valid.overall_score() == 8.3

    with pytest.raises(ValidationError):
        StructuredEvalPayload(
            prompt_adherence=11.0,  # out of range
            visual_quality=8.0,
            photorealism=7.5,
            product_presentation=9.0,
            visual_artifacts=8.5,
            summary="Invalid score test.",
        )


@pytest.mark.asyncio
async def test_cloudflare_retries_on_500_then_succeeds(monkeypatch):
    png = _make_png_bytes()
    b64 = base64.b64encode(png).decode("ascii")
    calls = {"count": 0}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, headers=None, json=None, files=None):
            calls["count"] += 1
            if calls["count"] == 1:
                return httpx.Response(503, json={"success": False, "errors": [{"message": "Transient error"}]})
            return httpx.Response(200, json={"success": True, "result": {"image": b64}})

    monkeypatch.setattr(httpx, "AsyncClient", FakeClient)
    provider = CloudflareImageProvider("acct", "tok", max_retries=1)
    spec = get_model("cf-flux-1-schnell")
    assert spec is not None
    outcome = await provider.generate(spec, "matte black headphones on concrete")
    assert outcome.succeeded is True
    assert len(outcome.attempts) == 2
    assert outcome.attempts[0].success is False
    assert outcome.attempts[1].success is True
    assert outcome.image_width == 64
    assert outcome.image_height == 64


@pytest.mark.asyncio
async def test_cloudflare_unconfigured_fails_gracefully():
    provider = CloudflareImageProvider("", "", max_retries=1)
    spec = get_model("cf-flux-1-schnell")
    assert spec is not None
    outcome = await provider.generate(spec, "test prompt")
    assert outcome.succeeded is False
    assert "not configured" in (outcome.error_message or "").lower()
