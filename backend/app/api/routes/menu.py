"""Owner menu item management routes (CRUD + availability + soft delete)."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.db.session import get_db
from app.models.models import MenuItem, Restaurant, User
from app.schemas.schemas import (
    MenuItemAvailabilityUpdate,
    MenuItemCreate,
    MenuItemResponse,
    MenuItemUpdate,
)

router = APIRouter(prefix="/menu-items", tags=["Menu Management"])


def _get_owned_menu_item(db: Session, item_id: int, owner: User) -> MenuItem:
    item = (
        db.query(MenuItem)
        .filter(MenuItem.id == item_id, MenuItem.is_deleted.is_(False))
        .first()
    )
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Menu item not found.",
        )
    restaurant = db.query(Restaurant).filter(Restaurant.id == item.restaurant_id).first()
    if not restaurant or restaurant.owner_id != owner.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only modify menu items belonging to your own restaurant.",
        )
    return item


@router.post("", response_model=MenuItemResponse, status_code=status.HTTP_201_CREATED)
def create_menu_item(
    payload: MenuItemCreate,
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    target_restaurant_id = payload.restaurant_id or owner.restaurant_id
    restaurant = (
        db.query(Restaurant)
        .filter(Restaurant.id == target_restaurant_id, Restaurant.owner_id == owner.id)
        .first()
    )
    if not restaurant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Target restaurant not found or does not belong to you.",
        )

    item = MenuItem(
        restaurant_id=restaurant.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
        price=payload.price,
        image_url=payload.image_url,
        is_available=payload.is_available,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.patch("/{item_id}", response_model=MenuItemResponse)
def update_menu_item(
    item_id: int,
    payload: MenuItemUpdate,
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    item = _get_owned_menu_item(db, item_id, owner)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return item


@router.patch("/{item_id}/availability", response_model=MenuItemResponse)
def toggle_menu_item_availability(
    item_id: int,
    payload: MenuItemAvailabilityUpdate,
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    item = _get_owned_menu_item(db, item_id, owner)
    item.is_available = payload.is_available
    db.commit()
    db.refresh(item)
    return item


@router.delete("/{item_id}")
def soft_delete_menu_item(
    item_id: int,
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """Soft-delete a menu item so past order item references remain intact."""
    item = _get_owned_menu_item(db, item_id, owner)
    item.is_deleted = True
    item.is_available = False
    db.commit()
    return {"message": f"Menu item '{item.name}' archived successfully.", "id": item.id}
