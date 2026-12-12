"""Restaurant owner dashboard, statistics, reminders, order transitions, and delivery assignment."""

from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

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
from app.services.order_service import resolve_order_reminders, transition_order_status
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
        .options(joinedload(Order.items))
        .filter(Order.restaurant_id.in_(target_ids))
    )
    if order_status:
        query = query.filter(Order.status == order_status.strip().lower())

    query = query.order_by(Order.created_at.desc(), Order.id.desc())
    return paginate_query(query, page=page, limit=limit)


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
    orders = db.query(Order).filter(Order.restaurant_id.in_(target_ids)).all()
    order_ids = [o.id for o in orders]

    gross_revenue = Decimal("0.00")
    refunded_amount = Decimal("0.00")
    if order_ids:
        ledger_rows = (
            db.query(PaymentLedger)
            .filter(
                PaymentLedger.order_id.in_(order_ids),
                PaymentLedger.transaction_status == "success",
            )
            .all()
        )
        for row in ledger_rows:
            amt = Decimal(str(row.amount))
            if row.transaction_type == "payment":
                gross_revenue += amt
            elif row.transaction_type == "refund":
                refunded_amount += amt

    pending_statuses = {"placed", "accepted", "preparing", "ready", "assigned", "out_for_delivery"}
    return OwnerStatsResponse(
        restaurant_id=target_ids[0],
        total_orders=len(orders),
        pending_orders=sum(1 for o in orders if o.status in pending_statuses),
        completed_orders=sum(1 for o in orders if o.status == "delivered"),
        cancelled_orders=sum(1 for o in orders if o.status == "cancelled"),
        gross_revenue=gross_revenue.quantize(Decimal("0.01")),
        refunded_amount=refunded_amount.quantize(Decimal("0.01")),
        net_revenue=max(Decimal("0.00"), gross_revenue - refunded_amount).quantize(Decimal("0.01")),
        pending_refund_requests=sum(1 for o in orders if o.return_status == "requested"),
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
        .options(joinedload(Order.items))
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

    return transition_order_status(db, order, payload.status, actor_role="owner")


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
        .options(joinedload(Order.items))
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
    db.refresh(order)
    return order
