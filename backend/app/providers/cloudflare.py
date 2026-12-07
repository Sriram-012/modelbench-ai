"""Cloudflare Workers AI image generation provider with monotonic timing and bounded retries."""
from __future__ import annotations

import asyncio
import base64
import io
import time
from dataclasses import dataclass, field

import httpx
from PIL import Image

from ..models_registry import ModelSpec

CF_API_BASE = "https://api.cloudflare.com/client/v4/accounts"


@dataclass
class AttemptRecord:
    attempt: int
    success: bool
    latency_ms: float
    error_message: str | None = None


@dataclass
class GenerationOutcome:
    succeeded: bool
    latency_ms: float
    attempts: list[AttemptRecord] = field(default_factory=list)
    image_bytes: bytes | None = None
    image_mime: str | None = None
    image_width: int | None = None
    image_height: int | None = None
    error_message: str | None = None


def _sniff_mime(data: bytes) -> str:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return "image/jpeg"


def _inspect_image(data: bytes) -> tuple[int | None, int | None]:
    try:
        with Image.open(io.BytesIO(data)) as img:
            return img.width, img.height
    except Exception:  # noqa: BLE001
        return None, None


class CloudflareImageProvider:
    def __init__(
        self,
        account_id: str,
        api_token: str,
        timeout_seconds: float = 45.0,
        max_retries: int = 1,
        base_url: str = CF_API_BASE,
    ) -> None:
        self._account_id = account_id.strip()
        self._api_token = api_token.strip()
        self._timeout = timeout_seconds
        self._max_retries = max(0, max_retries)
        self._base_url = base_url.rstrip("/")

    def is_configured(self) -> bool:
        return bool(self._account_id and self._api_token)

    async def check_health(self) -> tuple[str, str]:
        """Lightweight metadata check (zero generation neurons consumed)."""
        if not self.is_configured():
            return "unconfigured", "CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN is missing."
        url = f"{self._base_url}/{self._account_id}/ai/models/search"
        headers = {"Authorization": f"Bearer {self._api_token}"}
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.get(url, headers=headers, params={"task": "Text-to-Image"})
            if resp.status_code == 200:
                body = resp.json()
                count = len(body.get("result") or [])
                return "healthy", f"Connected to Cloudflare Workers AI ({count} text-to-image models indexed)."
            if resp.status_code in (401, 403):
                return "degraded", "Cloudflare API rejected credentials (HTTP 401/403)."
            return "degraded", f"Cloudflare metadata check returned HTTP {resp.status_code}."
        except Exception as exc:  # noqa: BLE001
            return "degraded", f"Cloudflare health check failed: {type(exc).__name__}"

    async def generate(self, spec: ModelSpec, prompt: str) -> GenerationOutcome:
        if not self.is_configured():
            return GenerationOutcome(
                succeeded=False,
                latency_ms=0.0,
                attempts=[AttemptRecord(attempt=1, success=False, latency_ms=0.0, error_message="Cloudflare credentials not configured.")],
                error_message="Cloudflare credentials not configured.",
            )

        url = f"{self._base_url}/{self._account_id}/ai/run/{spec.provider_model_id}"
        headers = {"Authorization": f"Bearer {self._api_token}"}
        trimmed = prompt.strip()[:2048]
        attempts: list[AttemptRecord] = []
        overall_start = time.perf_counter()

        total_tries = 1 + self._max_retries
        last_error = "Unknown Cloudflare error"

        for attempt_num in range(1, total_tries + 1):
            t0 = time.perf_counter()
            try:
                async with httpx.AsyncClient(timeout=self._timeout) as client:
                    if spec.request_format == "json_flux":
                        payload = {"prompt": trimmed, "steps": int(spec.default_params.get("steps", 4))}
                        resp = await client.post(url, headers=headers, json=payload)
                    elif spec.request_format == "multipart_flux2":
                        form_fields = {
                            "prompt": trimmed,
                            "width": str(spec.default_params.get("width", 1024)),
                            "height": str(spec.default_params.get("height", 1024)),
                        }
                        files = [(k, (None, v)) for k, v in form_fields.items()]
                        resp = await client.post(url, headers=headers, files=files)
                    elif spec.request_format == "json_sdxl":
                        payload = {
                            "prompt": trimmed,
                            "width": int(spec.default_params.get("width", 1024)),
                            "height": int(spec.default_params.get("height", 1024)),
                            "num_steps": int(spec.default_params.get("num_steps", 4)),
                            "guidance": float(spec.default_params.get("guidance", 7.5)),
                        }
                        resp = await client.post(url, headers=headers, json=payload)
                    else:
                        raise ValueError(f"Unsupported request format: {spec.request_format}")

                attempt_ms = round((time.perf_counter() - t0) * 1000.0, 1)

                if resp.status_code >= 400:
                    detail = self._extract_error(resp)
                    recoverable = resp.status_code in (408, 429) or resp.status_code >= 500
                    last_error = f"Cloudflare HTTP {resp.status_code}: {detail}"
                    attempts.append(AttemptRecord(attempt=attempt_num, success=False, latency_ms=attempt_ms, error_message=last_error))
                    if recoverable and attempt_num < total_tries:
                        await asyncio.sleep(0.8 * attempt_num)
                        continue
                    break

                img_bytes, mime = self._parse_image_response(resp)
                width, height = _inspect_image(img_bytes)
                attempts.append(AttemptRecord(attempt=attempt_num, success=True, latency_ms=attempt_ms))
                total_ms = round((time.perf_counter() - overall_start) * 1000.0, 1)
                return GenerationOutcome(
                    succeeded=True,
                    latency_ms=total_ms,
                    attempts=attempts,
                    image_bytes=img_bytes,
                    image_mime=mime,
                    image_width=width,
                    image_height=height,
                )
            except (httpx.TimeoutException, httpx.TransportError) as exc:
                attempt_ms = round((time.perf_counter() - t0) * 1000.0, 1)
                last_error = f"Cloudflare network error: {type(exc).__name__}"
                attempts.append(AttemptRecord(attempt=attempt_num, success=False, latency_ms=attempt_ms, error_message=last_error))
                if attempt_num < total_tries:
                    await asyncio.sleep(0.8 * attempt_num)
                    continue
                break
            except Exception as exc:  # noqa: BLE001
                attempt_ms = round((time.perf_counter() - t0) * 1000.0, 1)
                last_error = f"Cloudflare response error: {str(exc)[:180]}"
                attempts.append(AttemptRecord(attempt=attempt_num, success=False, latency_ms=attempt_ms, error_message=last_error))
                break

        total_ms = round((time.perf_counter() - overall_start) * 1000.0, 1)
        return GenerationOutcome(
            succeeded=False,
            latency_ms=total_ms,
            attempts=attempts,
            error_message=last_error,
        )

    @staticmethod
    def _extract_error(resp: httpx.Response) -> str:
        try:
            body = resp.json()
            errs = body.get("errors") or []
            if errs and isinstance(errs[0], dict):
                return str(errs[0].get("message", resp.text))[:180]
            return str(errs or resp.text)[:180]
        except ValueError:
            return resp.text[:180]

    @staticmethod
    def _parse_image_response(resp: httpx.Response) -> tuple[bytes, str]:
        ctype = resp.headers.get("content-type", "").split(";")[0].strip().lower()
        if ctype.startswith("image/"):
            return resp.content, ctype
        body = resp.json()
        if not body.get("success", True):
            errs = body.get("errors") or []
            msg = errs[0].get("message") if errs and isinstance(errs[0], dict) else str(errs)
            raise ValueError(f"API returned success=false: {msg[:160]}")
        b64 = (body.get("result") or {}).get("image")
        if not b64:
            raise ValueError("Response JSON did not contain result.image")
        raw = base64.b64decode(b64)
        return raw, _sniff_mime(raw)
