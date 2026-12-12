"""Delivery partner listing, assigned orders, and delivery completion routes."""

from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.db.session import get_db
from app.models.models import Order, User
from app.schemas.schemas import (
    OrderResponse,
    OrderStatusUpdate,
    PaginatedResponse,
    UserResponse,
)
from app.services.order_service import (
    order_query_options,
    serialize_order,
    serialize_paginated_orders,
    transition_order_status,
)
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/delivery", tags=["Delivery Partners"])


@router.get("/partners", response_model=List[UserResponse])
def list_delivery_partners(
    _owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """Allow restaurant owners to list available delivery partners for assignment."""
    return db.query(User).filter(User.role == "delivery").order_by(User.id.asc()).all()


@router.get("/orders", response_model=PaginatedResponse[OrderResponse])
def list_assigned_deliveries(
    order_status: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    partner: User = Depends(require_roles("delivery")),
    db: Session = Depends(get_db),
):
    """Return strictly orders assigned to the authenticated delivery partner."""
    query = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.delivery_partner_id == partner.id)
    )
    if order_status:
        query = query.filter(Order.status == order_status.strip().lower())

    query = query.order_by(Order.created_at.desc(), Order.id.desc())
    return serialize_paginated_orders(paginate_query(query, page=page, limit=limit))


@router.patch("/orders/{order_id}/status", response_model=OrderResponse)
def update_delivery_status(
    order_id: int,
    payload: OrderStatusUpdate,
    partner: User = Depends(require_roles("delivery")),
    db: Session = Depends(get_db),
):
    """Allow the assigned delivery partner to transition assigned -> out_for_delivery -> delivered."""
    order = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.delivery_partner_id != partner.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only update orders assigned specifically to you.",
        )

    return serialize_order(transition_order_status(db, order, payload.status, actor_role="delivery"))
