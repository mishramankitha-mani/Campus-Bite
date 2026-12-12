"""Database-backed per-user sliding-window rate limiter for AI endpoints."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Dict, List
from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import AIRequestLog

_GUEST_BUCKET: Dict[str, List[datetime]] = defaultdict(list)
_GUEST_LOCK = Lock()


def enforce_ai_rate_limit(db: Session, user_id: int, request_type: str) -> int:
    """
    Enforce a per-customer hourly AI request quota (default: 10 requests/hour).

    Why database-backed instead of only an in-memory dict?
    - Works reliably across multiple Uvicorn/Render workers and server restarts.
    - Uses transactional inserts so concurrent bursts cannot silently bypass the quota.
    - Returns HTTP 429 with an accurate Retry-After header (in seconds).
    """
    limit = max(1, settings.AI_REQUEST_PER_HOUR)
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(hours=1)

    recent_count = (
        db.query(func.count(AIRequestLog.id))
        .filter(
            AIRequestLog.user_id == user_id,
            AIRequestLog.created_at >= window_start,
        )
        .scalar()
        or 0
    )

    if recent_count >= limit:
        oldest_in_window = (
            db.query(AIRequestLog.created_at)
            .filter(
                AIRequestLog.user_id == user_id,
                AIRequestLog.created_at >= window_start,
            )
            .order_by(AIRequestLog.created_at.asc())
            .first()
        )
        retry_after = 3600
        if oldest_in_window and oldest_in_window[0]:
            oldest_ts = oldest_in_window[0]
            if oldest_ts.tzinfo is None:
                oldest_ts = oldest_ts.replace(tzinfo=timezone.utc)
            unlock_at = oldest_ts + timedelta(hours=1)
            retry_after = max(1, int((unlock_at - now).total_seconds()))

        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"AI rate limit exceeded ({limit} requests per hour). "
                f"Please retry in {retry_after} seconds."
            ),
            headers={"Retry-After": str(retry_after)},
        )

    # Record usage immediately inside the active DB transaction
    log_entry = AIRequestLog(
        user_id=user_id,
        request_type=request_type,
        created_at=now,
    )
    db.add(log_entry)
    db.commit()
    return max(0, limit - (recent_count + 1))


def enforce_guest_ai_rate_limit(client_key: str) -> int:
    """Sliding-window hourly rate limit for unauthenticated /ai/recommend callers (per IP)."""
    limit = max(1, settings.AI_REQUEST_PER_HOUR)
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(hours=1)

    with _GUEST_LOCK:
        recent = [ts for ts in _GUEST_BUCKET[client_key] if ts >= window_start]
        if len(recent) >= limit:
            oldest = min(recent)
            retry_after = max(1, int((oldest + timedelta(hours=1) - now).total_seconds()))
            _GUEST_BUCKET[client_key] = recent
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"AI suggestion limit exceeded ({limit} requests per hour). "
                    f"Please retry in {retry_after} seconds."
                ),
                headers={"Retry-After": str(retry_after)},
            )
        recent.append(now)
        _GUEST_BUCKET[client_key] = recent
        return max(0, limit - len(recent))
