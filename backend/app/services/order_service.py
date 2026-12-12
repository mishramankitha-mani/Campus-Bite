"""Transactional order lifecycle state machine, backend pricing, and refund service."""

from datetime import datetime, timezone
from decimal import Decimal
import uuid
from typing import Any, Dict, List, Set
from fastapi import HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.models.models import (
    AdminReminderLog,
    MenuItem,
    Order,
    OrderItem,
    PaymentLedger,
    Restaurant,
    User,
)
from app.schemas.schemas import OrderCreateRequest, OrderItemResponse, OrderResponse

# Strict state machine transitions
OWNER_TRANSITIONS: Dict[str, Set[str]] = {
    "placed": {"accepted", "cancelled"},
    "accepted": {"preparing", "cancelled"},
    "preparing": {"ready", "cancelled"},
    "ready": {"cancelled"},
    "assigned": {"cancelled"},
}

DELIVERY_TRANSITIONS: Dict[str, Set[str]] = {
    "assigned": {"out_for_delivery"},
    "out_for_delivery": {"delivered"},
}

TERMINAL_STATES = {"delivered", "cancelled"}


def order_query_options():
    """Eager-loading options to prevent N+1 queries when serializing OrderResponse."""
    return (
        joinedload(Order.items),
        joinedload(Order.restaurant),
        joinedload(Order.customer),
        joinedload(Order.delivery_partner),
        joinedload(Order.review),
    )


def serialize_order(order: Order) -> OrderResponse:
    """Convert an Order ORM row into an enriched OrderResponse for frontend & API clients."""
    return OrderResponse(
        id=order.id,
        customer_id=order.customer_id,
        restaurant_id=order.restaurant_id,
        delivery_partner_id=order.delivery_partner_id,
        delivery_address=order.delivery_address,
        status=order.status,
        subtotal=order.subtotal,
        payment_status=order.payment_status,
        return_status=order.return_status,
        return_reason=order.return_reason,
        created_at=order.created_at,
        updated_at=order.updated_at,
        items=[OrderItemResponse.model_validate(i) for i in order.items],
        restaurant_name=order.restaurant.name if order.restaurant else None,
        restaurant_address=order.restaurant.address if order.restaurant else None,
        customer_name=order.customer.full_name if order.customer else None,
        delivery_partner_name=(
            order.delivery_partner.full_name if order.delivery_partner else None
        ),
        has_review=order.review is not None,
        review_rating=order.review.rating if order.review else None,
    )


def serialize_paginated_orders(page_payload: Dict[str, Any]) -> Dict[str, Any]:
    """Serialize paginated Order ORM rows into enriched OrderResponse models."""
    return {
        **page_payload,
        "items": [serialize_order(o) for o in page_payload["items"]],
    }


def create_order_transaction(
    db: Session, customer: User, payload: OrderCreateRequest
) -> Order:
    """
    Execute the 14-step transactional checkout workflow:
    - Validates restaurant exists & is open.
    - Validates all menu items belong to the restaurant, exist, are not soft-deleted, and are available.
    - Computes monetary subtotal in Decimal strictly from database prices (never client prices).
    - Snapshots item_name & unit_price into order_items.
    - Records a simulated payment transaction in payment_ledger.
    - Creates an operational reminder for the restaurant owner.
    - Commits atomically or rolls back entirely on any failure.
    """
    try:
        restaurant = (
            db.query(Restaurant)
            .filter(Restaurant.id == payload.restaurant_id)
            .first()
        )
        if not restaurant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Restaurant not found.",
            )
        if not restaurant.is_open:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This restaurant is currently closed and not accepting orders.",
            )

        if not payload.items:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cart cannot be empty.",
            )

        # Merge duplicate menu_item_id lines safely
        qty_by_item_id: Dict[int, int] = {}
        for item_in in payload.items:
            qty_by_item_id[item_in.menu_item_id] = (
                qty_by_item_id.get(item_in.menu_item_id, 0) + item_in.quantity
            )

        menu_items = (
            db.query(MenuItem)
            .filter(MenuItem.id.in_(list(qty_by_item_id.keys())))
            .all()
        )
        menu_map = {m.id: m for m in menu_items}

        subtotal = Decimal("0.00")
        order_item_models = []

        for menu_item_id, qty in qty_by_item_id.items():
            menu_item = menu_map.get(menu_item_id)
            if not menu_item or menu_item.is_deleted:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Menu item #{menu_item_id} does not exist.",
                )
            if menu_item.restaurant_id != restaurant.id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="All items in a single order must belong to the same restaurant.",
                )
            if not menu_item.is_available:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"'{menu_item.name}' is currently unavailable.",
                )

            unit_price = Decimal(str(menu_item.price)).quantize(Decimal("0.01"))
            line_total = (unit_price * qty).quantize(Decimal("0.01"))
            subtotal += line_total

            order_item_models.append(
                OrderItem(
                    menu_item_id=menu_item.id,
                    item_name=menu_item.name,
                    quantity=qty,
                    unit_price=unit_price,
                    line_total=line_total,
                )
            )

        order = Order(
            customer_id=customer.id,
            restaurant_id=restaurant.id,
            delivery_partner_id=None,
            delivery_address=payload.delivery_address.strip(),
            status="placed",
            subtotal=subtotal.quantize(Decimal("0.01")),
            payment_status="paid",
            return_status="none",
        )
        db.add(order)
        db.flush()

        for oi in order_item_models:
            oi.order_id = order.id
            db.add(oi)

        payment_ref = f"PAY-{order.id}-{uuid.uuid4().hex[:10].upper()}"
        db.add(
            PaymentLedger(
                order_id=order.id,
                transaction_type="payment",
                amount=order.subtotal,
                transaction_status="success",
                transaction_reference=payment_ref,
            )
        )

        db.add(
            AdminReminderLog(
                restaurant_id=restaurant.id,
                order_id=order.id,
                reminder_type="pending_order",
                message=f"New order #{order.id} (INR {order.subtotal}) awaiting acceptance.",
                status="open",
            )
        )

        db.commit()
        loaded = (
            db.query(Order)
            .options(*order_query_options())
            .filter(Order.id == order.id)
            .first()
        )
        return loaded or order
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to process checkout transaction.",
        ) from exc


def issue_simulated_refund_if_needed(db: Session, order: Order) -> None:
    """
    Create a single simulated refund ledger entry for a paid order.
    Guarantees idempotency and prevents duplicate refunds.
    """
    existing_refund = (
        db.query(PaymentLedger)
        .filter(
            PaymentLedger.order_id == order.id,
            PaymentLedger.transaction_type == "refund",
            PaymentLedger.transaction_status == "success",
        )
        .first()
    )
    if existing_refund:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A refund has already been processed for this order.",
        )

    if order.payment_status == "paid":
        refund_ref = f"REF-{order.id}-{uuid.uuid4().hex[:10].upper()}"
        db.add(
            PaymentLedger(
                order_id=order.id,
                transaction_type="refund",
                amount=order.subtotal,
                transaction_status="success",
                transaction_reference=refund_ref,
            )
        )
        order.payment_status = "refunded"


def resolve_order_reminders(
    db: Session, order_id: int, reminder_type: str | None = None
) -> None:
    """Mark open operational reminders for an order as resolved."""
    query = db.query(AdminReminderLog).filter(
        AdminReminderLog.order_id == order_id,
        AdminReminderLog.status == "open",
    )
    if reminder_type:
        query = query.filter(AdminReminderLog.reminder_type == reminder_type)

    now = datetime.now(timezone.utc)
    for reminder in query.all():
        reminder.status = "resolved"
        reminder.resolved_at = now


def transition_order_status(
    db: Session, order: Order, new_status: str, actor_role: str
) -> Order:
    """Validate and apply an atomic order state machine transition."""
    if order.status in TERMINAL_STATES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Order is already in terminal state '{order.status}' and cannot be modified.",
        )

    transitions = OWNER_TRANSITIONS if actor_role == "owner" else DELIVERY_TRANSITIONS
    allowed_next = transitions.get(order.status, set())

    if new_status not in allowed_next:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid status transition from '{order.status}' to '{new_status}' for role '{actor_role}'.",
        )

    order.status = new_status
    if new_status == "cancelled":
        issue_simulated_refund_if_needed(db, order)
        resolve_order_reminders(db, order.id)
    elif new_status in {"accepted", "preparing", "ready", "delivered"}:
        resolve_order_reminders(db, order.id, reminder_type="pending_order")

    db.commit()
    loaded = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order.id)
        .first()
    )
    return loaded or order
