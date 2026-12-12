"""Restaurant browsing, menu listing, and owner restaurant updates."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.db.session import get_db
from app.models.models import MenuItem, Restaurant, User
from app.schemas.schemas import (
    MenuItemResponse,
    PaginatedResponse,
    RestaurantResponse,
    RestaurantUpdate,
)
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/restaurants", tags=["Restaurants"])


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
    return paginate_query(query, page=page, limit=limit)


@router.get("/{restaurant_id}", response_model=RestaurantResponse)
def get_restaurant(restaurant_id: int, db: Session = Depends(get_db)):
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Restaurant not found.",
        )
    return restaurant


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
    return restaurant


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
