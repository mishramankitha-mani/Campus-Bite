"""Restaurant owner dashboard, statistics, reminders, order transitions, and delivery assignment."""

from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.api.dependencies import require_roles
from app.db.session import get_db
from app.models.models import AdminReminderLog, Order, PaymentLedger, Restaurant, User
from app.schemas.schemas import (
    AssignDeliveryRequest,
    OrderResponse,
    OrderStatusUpdate,
    OwnerStatsResponse,
    PaginatedResponse,
    ReminderResponse,
)
from app.services.order_service import (
    order_query_options,
    resolve_order_reminders,
    serialize_order,
    serialize_paginated_orders,
    transition_order_status,
)
from app.utils.pagination import paginate_query

router = APIRouter(tags=["Restaurant Owner"])


def _get_owner_restaurant_ids(db: Session, owner: User) -> List[int]:
    rows = db.query(Restaurant.id).filter(Restaurant.owner_id == owner.id).all()
    return [r[0] for r in rows]


@router.get("/owner/orders", response_model=PaginatedResponse[OrderResponse])
def list_owner_orders(
    order_status: Optional[str] = Query(None, alias="status"),
    restaurant_id: Optional[int] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """List incoming and historical orders belonging strictly to the owner's restaurants."""
    owned_ids = _get_owner_restaurant_ids(db, owner)
    if not owned_ids:
        return {"items": [], "page": page, "limit": limit, "total": 0}

    if restaurant_id is not None and restaurant_id not in owned_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view orders for restaurants you own.",
        )

    target_ids = [restaurant_id] if restaurant_id is not None else owned_ids
    query = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.restaurant_id.in_(target_ids))
    )
    if order_status:
        query = query.filter(Order.status == order_status.strip().lower())

    query = query.order_by(Order.created_at.desc(), Order.id.desc())
    return serialize_paginated_orders(paginate_query(query, page=page, limit=limit))


@router.get("/owner/stats", response_model=OwnerStatsResponse)
def get_owner_stats(
    restaurant_id: Optional[int] = Query(None),
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """Compute order counts, gross revenue, refunds, and net revenue for the owner's restaurants."""
    owned_ids = _get_owner_restaurant_ids(db, owner)
    if not owned_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No restaurant found for this owner account.",
        )

    if restaurant_id is not None and restaurant_id not in owned_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied to stats for another owner's restaurant.",
        )

    target_ids = [restaurant_id] if restaurant_id is not None else owned_ids
    pending_statuses = ("placed", "accepted", "preparing", "ready", "assigned", "out_for_delivery")

    order_counts = (
        db.query(
            func.count(Order.id),
            func.sum(case((Order.status.in_(pending_statuses), 1), else_=0)),
            func.sum(case((Order.status == "delivered", 1), else_=0)),
            func.sum(case((Order.status == "cancelled", 1), else_=0)),
            func.sum(case((Order.return_status == "requested", 1), else_=0)),
        )
        .filter(Order.restaurant_id.in_(target_ids))
        .one()
    )

    total_orders = int(order_counts[0] or 0)
    pending_orders = int(order_counts[1] or 0)
    completed_orders = int(order_counts[2] or 0)
    cancelled_orders = int(order_counts[3] or 0)
    pending_refunds = int(order_counts[4] or 0)

    ledger_totals = (
        db.query(
            func.coalesce(
                func.sum(case((PaymentLedger.transaction_type == "payment", PaymentLedger.amount), else_=0)),
                0,
            ),
            func.coalesce(
                func.sum(case((PaymentLedger.transaction_type == "refund", PaymentLedger.amount), else_=0)),
                0,
            ),
        )
        .join(Order, Order.id == PaymentLedger.order_id)
        .filter(
            Order.restaurant_id.in_(target_ids),
            PaymentLedger.transaction_status == "success",
        )
        .one()
    )

    gross_revenue = Decimal(str(ledger_totals[0] or 0)).quantize(Decimal("0.01"))
    refunded_amount = Decimal(str(ledger_totals[1] or 0)).quantize(Decimal("0.01"))

    return OwnerStatsResponse(
        restaurant_id=target_ids[0],
        total_orders=total_orders,
        pending_orders=pending_orders,
        completed_orders=completed_orders,
        cancelled_orders=cancelled_orders,
        gross_revenue=gross_revenue,
        refunded_amount=refunded_amount,
        net_revenue=max(Decimal("0.00"), gross_revenue - refunded_amount).quantize(Decimal("0.01")),
        pending_refund_requests=pending_refunds,
    )


@router.get("/owner/reminders", response_model=List[ReminderResponse])
def list_owner_reminders(
    status_filter: str = Query("open", alias="status"),
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """Return pending operational reminders (unaccepted orders & open refund requests)."""
    owned_ids = _get_owner_restaurant_ids(db, owner)
    if not owned_ids:
        return []

    query = db.query(AdminReminderLog).filter(
        AdminReminderLog.restaurant_id.in_(owned_ids)
    )
    if status_filter != "all":
        query = query.filter(AdminReminderLog.status == status_filter)
    return query.order_by(AdminReminderLog.created_at.desc()).all()


@router.patch("/orders/{order_id}/status", response_model=OrderResponse)
def owner_update_order_status(
    order_id: int,
    payload: OrderStatusUpdate,
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """Advance an order through owner-controlled states: placed -> accepted -> preparing -> ready (or cancel)."""
    owned_ids = _get_owner_restaurant_ids(db, owner)
    order = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.restaurant_id not in owned_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage orders belonging to your own restaurant.",
        )

    return serialize_order(transition_order_status(db, order, payload.status, actor_role="owner"))


@router.post("/orders/{order_id}/assign", response_model=OrderResponse)
def assign_delivery_partner(
    order_id: int,
    payload: AssignDeliveryRequest,
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """Assign a verified delivery partner to a 'ready' order, transitioning it to 'assigned'."""
    owned_ids = _get_owner_restaurant_ids(db, owner)
    order = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.restaurant_id not in owned_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only assign delivery partners to your own restaurant's orders.",
        )
    if order.status != "ready":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Delivery partner can only be assigned when order status is 'ready' (currently '{order.status}').",
        )

    partner = (
        db.query(User)
        .filter(User.id == payload.delivery_partner_id, User.role == "delivery")
        .first()
    )
    if not partner:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Delivery partner account not found.",
        )

    order.delivery_partner_id = partner.id
    order.status = "assigned"
    resolve_order_reminders(db, order.id, reminder_type="pending_order")
    db.commit()
    loaded = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order.id)
        .first()
    )
    return serialize_order(loaded or order)
