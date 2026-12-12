"""Customer order checkout, history, address updates, and cancellation routes."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.dependencies import get_current_user, require_roles
from app.db.session import get_db
from app.models.models import Order, Restaurant, User
from app.schemas.schemas import (
    OrderAddressUpdate,
    OrderCreateRequest,
    OrderResponse,
    PaginatedResponse,
)
from app.services.order_service import (
    create_order_transaction,
    issue_simulated_refund_if_needed,
    order_query_options,
    resolve_order_reminders,
    serialize_order,
    serialize_paginated_orders,
)
from app.utils.pagination import paginate_query

router = APIRouter(prefix="/orders", tags=["Customer Orders"])


@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
def place_order(
    payload: OrderCreateRequest,
    customer: User = Depends(require_roles("customer")),
    db: Session = Depends(get_db),
):
    """Create a new order with authoritative backend pricing and simulated payment."""
    return serialize_order(create_order_transaction(db, customer, payload))


@router.get("/my", response_model=PaginatedResponse[OrderResponse])
def list_my_orders(
    order_status: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    customer: User = Depends(require_roles("customer")),
    db: Session = Depends(get_db),
):
    """Return paginated order history belonging strictly to the logged-in customer."""
    query = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.customer_id == customer.id)
    )
    if order_status:
        query = query.filter(Order.status == order_status.strip().lower())

    query = query.order_by(Order.created_at.desc(), Order.id.desc())
    return serialize_paginated_orders(paginate_query(query, page=page, limit=limit))


@router.get("/{order_id}", response_model=OrderResponse)
def get_order_detail(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetch an order only if the caller is the customer, restaurant owner, or assigned delivery partner."""
    order = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Order not found.",
        )

    is_customer = current_user.role == "customer" and order.customer_id == current_user.id
    is_delivery = (
        current_user.role == "delivery"
        and order.delivery_partner_id == current_user.id
    )
    is_owner = False
    if current_user.role == "owner":
        restaurant = (
            db.query(Restaurant)
            .filter(Restaurant.id == order.restaurant_id, Restaurant.owner_id == current_user.id)
            .first()
        )
        is_owner = restaurant is not None

    if not (is_customer or is_owner or is_delivery):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view this order.",
        )
    return serialize_order(order)


@router.patch("/{order_id}/address", response_model=OrderResponse)
def update_order_address(
    order_id: int,
    payload: OrderAddressUpdate,
    customer: User = Depends(require_roles("customer")),
    db: Session = Depends(get_db),
):
    """Allow customer to update delivery address only while status is 'placed'."""
    order = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.customer_id != customer.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only edit your own orders.",
        )
    if order.status != "placed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Delivery address can only be changed while the order status is 'placed'.",
        )

    order.delivery_address = payload.delivery_address.strip()
    db.commit()
    db.refresh(order)
    return serialize_order(order)


@router.post("/{order_id}/cancel", response_model=OrderResponse)
def cancel_customer_order(
    order_id: int,
    customer: User = Depends(require_roles("customer")),
    db: Session = Depends(get_db),
):
    """Allow customer to cancel their own 'placed' order and receive an automatic simulated refund."""
    order = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.customer_id != customer.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only cancel your own orders.",
        )
    if order.status != "placed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot cancel order in '{order.status}' status. Only 'placed' orders can be cancelled by customers.",
        )

    order.status = "cancelled"
    issue_simulated_refund_if_needed(db, order)
    resolve_order_reminders(db, order.id)
    db.commit()
    db.refresh(order)
    return serialize_order(order)
