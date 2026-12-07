"""Application configuration loaded from environment variables."""
from __future__ import annotations

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    database_url: str = "sqlite:///./modelbench.db"

    cloudflare_account_id: str = ""
    cloudflare_api_token: str = ""

    gemini_api_key: str = ""
    gemini_eval_model: str = "gemini-3.5-flash-lite"

    app_access_token: str = ""
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    rate_limit_per_minute: int = 6
    daily_provider_call_limit: int = 40
    provider_timeout_seconds: float = 45.0
    max_retries: int = 1

    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    def is_auth_required(self) -> bool:
        return bool(self.app_access_token.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
