"""Application settings loaded from environment variables via Pydantic Settings."""

from functools import lru_cache
from typing import List
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlparse, urlunparse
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
    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:3000,http://localhost:5500,http://127.0.0.1:5500"
    )

    # Google Gemini AI Integration
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash"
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
        Normalize Supabase/Render PostgreSQL connection strings for SQLAlchemy 2.0 + psycopg2.
        Converts legacy `postgres://` prefix to `postgresql+psycopg2://`, strips Prisma-only
        query params (`pgbouncer`, `connection_limit`) that libpq rejects, and ensures
        SSL is enabled for remote Supabase hosts.
        """
        url = self.DATABASE_URL.strip()
        if url.startswith("DATABASE_URL="):
            url = url[len("DATABASE_URL="):].strip()
        if url.startswith("psql "):
            url = url[len("psql "):].strip()
        if (url.startswith('"') and url.endswith('"')) or (url.startswith("'") and url.endswith("'")):
            url = url[1:-1].strip()
        if not url:
            raise ValueError(
                "DATABASE_URL is empty. Set DATABASE_URL in Render Environment Variables to your Supabase PostgreSQL URI."
            )

        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql+psycopg2://", 1)
        elif url.startswith("postgresql://"):
            url = url.replace("postgresql://", "postgresql+psycopg2://", 1)

        if url.startswith("sqlite"):
            return url

        # Safely URL-encode unencoded special characters (such as '@', '#', '[', ']') in the DB password
        if "://" in url:
            scheme, rest = url.split("://", 1)
            if "/" in rest:
                authority, path_and_query = rest.split("/", 1)
                path_and_query = "/" + path_and_query
            else:
                authority, path_and_query = rest, ""
            if "@" in authority:
                userinfo, hostport = authority.rsplit("@", 1)
                if ":" in userinfo:
                    db_user, db_pass = userinfo.split(":", 1)
                    encoded_pass = quote(unquote(db_pass), safe="")
                    url = f"{scheme}://{db_user}:{encoded_pass}@{hostport}{path_and_query}"

        parsed = urlparse(url)
        query_params = [
            (k, v)
            for k, v in parse_qsl(parsed.query, keep_blank_values=True)
            if k.lower() not in {"pgbouncer", "connection_limit"}
        ]
        has_sslmode = any(k.lower() == "sslmode" for k, _ in query_params)
        if ("supabase.co" in url or "supabase.com" in url) and not has_sslmode:
            query_params.append(("sslmode", "require"))

        return urlunparse(parsed._replace(query=urlencode(query_params)))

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
