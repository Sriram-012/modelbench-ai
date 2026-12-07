"""Gemini multimodal image evaluation adapter with strict Pydantic validation."""
from __future__ import annotations

import asyncio
import json
import time
from dataclasses import dataclass

from pydantic import BaseModel, Field, ValidationError

EVAL_SYSTEM_PROMPT = """You are an objective computer-vision evaluation assistant for an AI model benchmarking platform.
Evaluate the provided generated image against the user prompt.
Score each of the five criteria strictly on a 1.0 to 10.0 scale (one decimal place):
1. prompt_adherence: How accurately the image matches every requested subject, detail, and composition in the prompt.
2. visual_quality: Sharpness, lighting balance, composition, and overall aesthetic polish.
3. photorealism: Natural textures, realistic lighting physics, and absence of synthetic plastic appearance.
4. product_presentation: Framing, subject prominence, and commercial or editorial presentation quality.
5. visual_artifacts: Cleanliness and absence of distortions, mangled geometry, extra limbs, text garbling, or noise (10.0 = completely clean, 1.0 = severe artifacts).

Return strictly valid JSON with keys:
{
  "prompt_adherence": float (1.0-10.0),
  "visual_quality": float (1.0-10.0),
  "photorealism": float (1.0-10.0),
  "product_presentation": float (1.0-10.0),
  "visual_artifacts": float (1.0-10.0),
  "summary": "Concise 1-2 sentence technical assessment without emojis.",
  "strengths": ["short point 1", "short point 2"],
  "weaknesses": ["short point 1"]
}
"""


class StructuredEvalPayload(BaseModel):
    prompt_adherence: float = Field(..., ge=1.0, le=10.0)
    visual_quality: float = Field(..., ge=1.0, le=10.0)
    photorealism: float = Field(..., ge=1.0, le=10.0)
    product_presentation: float = Field(..., ge=1.0, le=10.0)
    visual_artifacts: float = Field(..., ge=1.0, le=10.0)
    summary: str = Field(..., min_length=5, max_length=600)
    strengths: list[str] = Field(default_factory=list, max_length=5)
    weaknesses: list[str] = Field(default_factory=list, max_length=5)

    def overall_score(self) -> float:
        avg = (
            self.prompt_adherence
            + self.visual_quality
            + self.photorealism
            + self.product_presentation
            + self.visual_artifacts
        ) / 5.0
        return round(avg, 2)


@dataclass
class EvaluationOutcome:
    succeeded: bool
    latency_ms: float
    model_used: str
    payload: StructuredEvalPayload | None = None
    error_message: str | None = None


class GeminiEvaluator:
    def __init__(
        self,
        api_key: str,
        model_name: str = "gemini-3.5-flash-lite",
        timeout_seconds: float = 35.0,
    ) -> None:
        self._api_key = api_key.strip()
        self.model_name = model_name.strip() or "gemini-3.5-flash-lite"
        self._timeout = timeout_seconds
        self._client = None

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def _get_client(self):
        if self._client is None:
            from google import genai

            self._client = genai.Client(api_key=self._api_key)
        return self._client

    async def check_health(self) -> tuple[str, str]:
        if not self.is_configured():
            return "unconfigured", "GEMINI_API_KEY is not configured; manual evaluation fallback will be used."
        return (
            "healthy",
            f"Configured for multimodal evaluation using {self.model_name} (paid Gemini image generation disabled).",
        )

    async def evaluate_image(
        self,
        prompt: str,
        image_bytes: bytes,
        image_mime: str,
    ) -> EvaluationOutcome:
        t0 = time.perf_counter()
        if not self.is_configured():
            return EvaluationOutcome(
                succeeded=False,
                latency_ms=0.0,
                model_used=self.model_name,
                error_message="GEMINI_API_KEY is not configured. Use manual evaluation controls.",
            )

        try:
            from google.genai import types

            client = self._get_client()
            contents = [
                f"Evaluate this image generated for the prompt:\n{prompt}",
                types.Part.from_bytes(data=image_bytes, mime_type=image_mime or "image/jpeg"),
            ]
            resp = await asyncio.wait_for(
                client.aio.models.generate_content(
                    model=self.model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        system_instruction=EVAL_SYSTEM_PROMPT,
                        response_mime_type="application/json",
                        temperature=0.1,
                    ),
                ),
                timeout=self._timeout,
            )
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
            raw_text = (resp.text or "").strip()
            if not raw_text:
                return EvaluationOutcome(
                    succeeded=False,
                    latency_ms=elapsed_ms,
                    model_used=self.model_name,
                    error_message="Gemini returned an empty evaluation response.",
                )
            data = json.loads(raw_text)
            parsed = StructuredEvalPayload.model_validate(data)
            return EvaluationOutcome(
                succeeded=True,
                latency_ms=elapsed_ms,
                model_used=self.model_name,
                payload=parsed,
            )
        except (json.JSONDecodeError, ValidationError) as exc:
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
            return EvaluationOutcome(
                succeeded=False,
                latency_ms=elapsed_ms,
                model_used=self.model_name,
                error_message=f"Gemini evaluation output failed schema validation: {str(exc)[:180]}",
            )
        except asyncio.TimeoutError:
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
            return EvaluationOutcome(
                succeeded=False,
                latency_ms=elapsed_ms,
                model_used=self.model_name,
                error_message="Gemini evaluation timed out. Use manual evaluation controls.",
            )
        except Exception as exc:  # noqa: BLE001
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
            msg = str(exc)
            if "RESOURCE_EXHAUSTED" in msg or "429" in msg or "quota" in msg.lower():
                friendly = "Gemini evaluation quota exhausted or rate limited. Use manual evaluation controls."
            else:
                friendly = f"Gemini evaluation error: {msg[:180]}"
            return EvaluationOutcome(
                succeeded=False,
                latency_ms=elapsed_ms,
                model_used=self.model_name,
                error_message=friendly,
            )
