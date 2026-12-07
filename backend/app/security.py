"""Rate limiting, daily provider call quotas, and access token enforcement."""
from __future__ import annotations

import hmac
import time
from collections import defaultdict, deque
from datetime import datetime, timezone

from fastapi import HTTPException, Request, status
from sqlalchemy.orm import Session

from .config import Settings
from .db import ProviderCallLog


class SlidingWindowRateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, limit_per_minute: int) -> None:
        if limit_per_minute <= 0:
            return
        now = time.monotonic()
        window_start = now - 60.0
        bucket = self._hits[key]
        while bucket and bucket[0] < window_start:
            bucket.popleft()
        if len(bucket) >= limit_per_minute:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"Rate limit exceeded ({limit_per_minute} requests/minute). "
                    "Wait briefly before running another benchmark."
                ),
            )
        bucket.append(now)

    def reset(self) -> None:
        self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def verify_access_token(request: Request, settings: Settings) -> None:
    expected = settings.app_access_token.strip()
    if not expected:
        return
    provided = request.headers.get("x-access-token", "").strip()
    if not provided:
        auth = request.headers.get("authorization", "").strip()
        if auth.lower().startswith("bearer "):
            provided = auth[7:].strip()
    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=(
                "Live benchmark execution is protected to safeguard free-tier provider quotas. "
                "Provide a valid X-Access-Token or explore saved genuine benchmarks in read-only demo mode."
            ),
        )


def count_calls_today(db: Session, provider: str | None = None) -> int:
    start_of_day = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    q = db.query(ProviderCallLog).filter(ProviderCallLog.created_at >= start_of_day)
    if provider:
        q = q.filter(ProviderCallLog.provider == provider)
    return q.count()


def enforce_daily_call_limit(db: Session, settings: Settings, planned_calls: int) -> None:
    used = count_calls_today(db)
    if used + planned_calls > settings.daily_provider_call_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Daily provider call limit reached ({used}/{settings.daily_provider_call_limit} calls used today). "
                "Explore existing benchmark history or try again tomorrow."
            ),
        )
