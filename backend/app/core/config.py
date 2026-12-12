"""Application settings loaded from environment variables via Pydantic Settings."""

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized, type-safe configuration for Campus Byte FastAPI backend."""

    APP_NAME: str = "Campus Byte API"
    APP_VERSION: str = "1.0.0"

    # Database: Supabase PostgreSQL connection string (or local SQLite fallback for tests)
    DATABASE_URL: str = "sqlite:///./campus_byte.db"

    # JWT Authentication
    JWT_SECRET: str = "change-me-in-production-use-32-byte-secret"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 30
    JWT_REFRESH_EXPIRE_DAYS: int = 7

    # CORS Origins (comma-separated list)
    CORS_ORIGINS: str = "http://localhost:5500,http://127.0.0.1:5500"

    # Google Gemini AI Integration
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    AI_REQUEST_PER_HOUR: int = 10

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=True,
    )

    @property
    def normalized_database_url(self) -> str:
        """
        Normalize Supabase/Render PostgreSQL connection strings for SQLAlchemy 2.0.
        Converts legacy `postgres://` prefix to `postgresql+psycopg2://` and ensures
        SSL is enabled for remote Supabase hosts.
        """
        url = self.DATABASE_URL.strip()
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg2://", 1)
        elif url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg2://", 1)

        # Enforce SSL automatically when connecting to Supabase cloud hosts
        if "supabase.co" in url or "supabase.com" in url:
            if "sslmode=" not in url:
                separator = "&" if "?" in url else "?"
                url = f"{url}{separator}sslmode=require"
        return url

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS_ORIGINS into a clean list of explicit origins."""
        return [
            origin.strip().rstrip("/")
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip()
        ]


@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
