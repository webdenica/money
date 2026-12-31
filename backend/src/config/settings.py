from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "MoneyVault API"
    app_env: str = "development"
    debug: bool = False
    api_prefix: str = "/api/v1"
    secret_key: str = "dev-only-change-in-production"

    database_url: str = "sqlite+aiosqlite:///./money_local.db"
    cors_origins: str = (
        "http://localhost:5173,http://localhost:3000,http://localhost:8080,"
        "capacitor://localhost,http://localhost,https://localhost"
    )

    price_sync_interval_hours: int = 4
    staking_check_interval_minutes: int = 60
    coingecko_api_key: str = ""
    enable_scheduler: bool = True

    @field_validator("price_sync_interval_hours")
    @classmethod
    def validate_sync_hours(cls, value: int) -> int:
        return max(1, min(24, value))

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
