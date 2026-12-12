"""Restaurant browsing, menu listing, and owner restaurant updates."""

from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.db.session import get_db
from app.models.models import MenuItem, Restaurant, Review, User
from app.schemas.schemas import (
    MenuItemResponse,
    PaginatedResponse,
    RestaurantResponse,
    RestaurantUpdate,
)
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/restaurants", tags=["Restaurants"])


def _enrich_restaurants(db: Session, restaurants: List[Restaurant]) -> List[RestaurantResponse]:
    """Attach computed review ratings and non-deleted dish counts using batched aggregate queries."""
    if not restaurants:
        return []
    rest_ids = [r.id for r in restaurants]

    review_stats: Dict[int, tuple] = {}
    for rest_id, avg_rating, cnt in (
        db.query(Review.restaurant_id, func.avg(Review.rating), func.count(Review.id))
        .filter(Review.restaurant_id.in_(rest_ids))
        .group_by(Review.restaurant_id)
        .all()
    ):
        review_stats[rest_id] = (round(float(avg_rating), 2), int(cnt))

    dish_counts: Dict[int, int] = {
        rest_id: int(cnt)
        for rest_id, cnt in (
            db.query(MenuItem.restaurant_id, func.count(MenuItem.id))
            .filter(MenuItem.restaurant_id.in_(rest_ids), MenuItem.is_deleted.is_(False))
            .group_by(MenuItem.restaurant_id)
            .all()
        )
    }

    enriched: List[RestaurantResponse] = []
    for r in restaurants:
        avg_val, rev_cnt = review_stats.get(r.id, (None, 0))
        enriched.append(
            RestaurantResponse(
                id=r.id,
                owner_id=r.owner_id,
                name=r.name,
                description=r.description,
                address=r.address,
                contact_number=r.contact_number,
                image_url=r.image_url,
                is_open=r.is_open,
                average_rating=avg_val,
                review_count=rev_cnt,
                dish_count=dish_counts.get(r.id, 0),
                created_at=r.created_at,
            )
        )
    return enriched


@router.get("", response_model=PaginatedResponse[RestaurantResponse])
def list_restaurants(
    search: Optional[str] = Query(None, max_length=120),
    is_open: Optional[bool] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Browse campus restaurants with optional search, open-status filter, and pagination."""
    query = db.query(Restaurant)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            Restaurant.name.ilike(pattern) | Restaurant.description.ilike(pattern)
        )
    if is_open is not None:
        query = query.filter(Restaurant.is_open == is_open)

    query = query.order_by(Restaurant.id.asc())
    page_data = paginate_query(query, page=page, limit=limit)
    page_data["items"] = _enrich_restaurants(db, page_data["items"])
    return page_data


@router.get("/{restaurant_id}", response_model=RestaurantResponse)
def get_restaurant(restaurant_id: int, db: Session = Depends(get_db)):
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Restaurant not found.",
        )
    return _enrich_restaurants(db, [restaurant])[0]


@router.patch("/{restaurant_id}", response_model=RestaurantResponse)
def update_restaurant(
    restaurant_id: int,
    payload: RestaurantUpdate,
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """Allow an authenticated restaurant owner to update only their own restaurant."""
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Restaurant not found.",
        )
    if restaurant.owner_id != owner.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage restaurants that belong to you.",
        )

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(restaurant, field, value)

    db.commit()
    db.refresh(restaurant)
    return _enrich_restaurants(db, [restaurant])[0]


@router.get("/{restaurant_id}/menu", response_model=PaginatedResponse[MenuItemResponse])
def get_restaurant_menu(
    restaurant_id: int,
    search: Optional[str] = Query(None, max_length=120),
    available_only: bool = Query(False),
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """Return non-deleted menu items for a specific restaurant."""
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Restaurant not found.",
        )

    query = db.query(MenuItem).filter(
        MenuItem.restaurant_id == restaurant_id,
        MenuItem.is_deleted.is_(False),
    )
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            MenuItem.name.ilike(pattern) | MenuItem.description.ilike(pattern)
        )
    if available_only:
        query = query.filter(MenuItem.is_available.is_(True))

    query = query.order_by(MenuItem.id.asc())
    return paginate_query(query, page=page, limit=limit)
