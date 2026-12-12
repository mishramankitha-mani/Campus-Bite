"""Campus Byte FastAPI application entry point."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import (
    ai,
    auth,
    delivery,
    menu,
    orders,
    owner,
    restaurants,
    reviews_refunds,
)
from app.core.config import settings
from app.db.seed import seed_database
from app.db.session import Base, SessionLocal, check_db_connection, engine


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """
    Startup lifecycle:
    1. Guard against insecure default JWT_SECRET in production PostgreSQL environments.
    2. Create missing tables non-destructively (never drops existing Supabase data).
    3. Run idempotent demo seeding.
    """
    if (
        not settings.normalized_database_url.startswith("sqlite")
        and settings.JWT_SECRET.startswith("change-me")
    ):
        raise RuntimeError(
            "Refusing to start against PostgreSQL with the default placeholder JWT_SECRET."
        )
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description=(
        "Campus Byte — AI-Powered Campus Restaurant Ordering and Delivery Management System. "
        "Built with FastAPI, SQLAlchemy, Supabase PostgreSQL, JWT + Bcrypt Auth, and Google Gemini."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Explicit CORS origins (never wildcard '*' when credentials/auth headers are enabled)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.exception_handler(Exception)
async def global_exception_handler(_request: Request, _exc: Exception):
    """Prevent leaking database credentials or internal tracebacks to clients."""
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected internal server error occurred."},
    )


@app.get("/", tags=["System"])
def root():
    """Root landing endpoint (resolves 404 when visiting base backend URL)."""
    return {
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "status": "running",
        "docs": "/docs",
        "health": "/health",
    }


@app.get("/health", tags=["System"])
def health_check():
    """Live application and Supabase/PostgreSQL connectivity probe."""
    db_ok = check_db_connection()
    payload = {
        "status": "healthy" if db_ok else "degraded",
        "database": "connected" if db_ok else "disconnected",
        "database_backend": "sqlite" if settings.normalized_database_url.startswith("sqlite") else "postgresql",
        "ai_configured": bool(
            settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.startswith("your_")
        ),
        "gemini_model": settings.GEMINI_MODEL,
        "rate_limit_per_hour": settings.AI_REQUEST_PER_HOUR,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
    }
    if not db_ok:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content=payload,
        )
    return payload


# Register all Campus Byte API routers
app.include_router(auth.router)
app.include_router(restaurants.router)
app.include_router(menu.router)
app.include_router(orders.router)
app.include_router(owner.router)
app.include_router(delivery.router)
app.include_router(reviews_refunds.router)
app.include_router(ai.router)
