"""Pagination helper returning consistent { items, page, limit, total } payloads."""

from typing import Any, Dict
from sqlalchemy.orm import Query


def paginate_query(query: Query, page: int = 1, limit: int = 10) -> Dict[str, Any]:
    """Safely clamp page/limit and execute total count + offset slice."""
    safe_page = max(1, page)
    safe_limit = max(1, min(limit, 100))
    total = query.count()
    items = query.offset((safe_page - 1) * safe_limit).limit(safe_limit).all()
    return {
        "items": items,
        "page": safe_page,
        "limit": safe_limit,
        "total": total,
    }
