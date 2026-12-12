"""Customer food reviews, post-delivery refund requests, owner approval, and payment ledger routes."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.api.dependencies import get_current_user, require_roles
from app.db.session import get_db
from app.models.models import (
    AdminReminderLog,
    Order,
    PaymentLedger,
    Restaurant,
    Review,
    User,
)
from app.schemas.schemas import (
    OrderResponse,
    PaginatedResponse,
    PaymentLedgerResponse,
    RefundDecisionUpdate,
    RefundRequestCreate,
    ReviewCreateRequest,
    ReviewResponse,
)
from app.services.order_service import (
    issue_simulated_refund_if_needed,
    order_query_options,
    resolve_order_reminders,
    serialize_order,
)
from app.utils.pagination import paginate_query

router = APIRouter(tags=["Reviews, Refunds & Payments"])


@router.post("/orders/{order_id}/review", response_model=ReviewResponse, status_code=status.HTTP_201_CREATED)
def submit_order_review(
    order_id: int,
    payload: ReviewCreateRequest,
    customer: User = Depends(require_roles("customer")),
    db: Session = Depends(get_db),
):
    """Submit a 1–5 star review strictly for the customer's own delivered order (no duplicates)."""
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    if order.customer_id != customer.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only review your own orders.",
        )
    if order.status != "delivered":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reviews can only be submitted after an order is delivered.",
        )

    existing = (
        db.query(Review)
        .filter(Review.order_id == order.id, Review.customer_id == customer.id)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You have already submitted a review for this order.",
        )

    review = Review(
        order_id=order.id,
        customer_id=customer.id,
        restaurant_id=order.restaurant_id,
        rating=payload.rating,
        comment=payload.comment.strip(),
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return ReviewResponse(
        id=review.id,
        order_id=review.order_id,
        customer_id=review.customer_id,
        restaurant_id=review.restaurant_id,
        rating=review.rating,
        comment=review.comment,
        customer_name=customer.full_name,
        created_at=review.created_at,
    )


@router.get("/restaurants/{restaurant_id}/reviews", response_model=PaginatedResponse[ReviewResponse])
def list_restaurant_reviews(
    restaurant_id: int,
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
):
    restaurant = db.query(Restaurant).filter(Restaurant.id == restaurant_id).first()
    if not restaurant:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Restaurant not found.")

    query = (
        db.query(Review)
        .options(joinedload(Review.customer))
        .filter(Review.restaurant_id == restaurant_id)
        .order_by(Review.created_at.desc())
    )
    page_data = paginate_query(query, page=page, limit=limit)
    page_data["items"] = [
        ReviewResponse(
            id=r.id,
            order_id=r.order_id,
            customer_id=r.customer_id,
            restaurant_id=r.restaurant_id,
            rating=r.rating,
            comment=r.comment,
            customer_name=r.customer.full_name if r.customer else "Student",
            created_at=r.created_at,
        )
        for r in page_data["items"]
    ]
    return page_data


@router.post("/orders/{order_id}/return", response_model=OrderResponse)
def request_order_refund(
    order_id: int,
    payload: RefundRequestCreate,
    customer: User = Depends(require_roles("customer")),
    db: Session = Depends(get_db),
):
    """Customer submits a refund/return request after an order is delivered."""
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
            detail="You can only request refunds for your own orders.",
        )
    if order.status != "delivered":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Refund requests are only permitted for delivered orders.",
        )
    if order.return_status != "none":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A refund request for this order is already '{order.return_status}'.",
        )

    order.return_status = "requested"
    order.return_reason = payload.reason.strip()
    db.add(
        AdminReminderLog(
            restaurant_id=order.restaurant_id,
            order_id=order.id,
            reminder_type="pending_refund",
            message=f"Refund requested for Order #{order.id}: {order.return_reason[:120]}",
            status="open",
        )
    )
    db.commit()
    db.refresh(order)
    return serialize_order(order)


@router.patch("/orders/{order_id}/return", response_model=OrderResponse)
def decide_order_refund(
    order_id: int,
    payload: RefundDecisionUpdate,
    owner: User = Depends(require_roles("owner")),
    db: Session = Depends(get_db),
):
    """Restaurant owner approves or rejects a customer's refund request transactionally."""
    order = (
        db.query(Order)
        .options(*order_query_options())
        .filter(Order.id == order_id)
        .first()
    )
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    restaurant = (
        db.query(Restaurant)
        .filter(Restaurant.id == order.restaurant_id, Restaurant.owner_id == owner.id)
        .first()
    )
    if not restaurant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only review refund requests for your own restaurant.",
        )
    if order.return_status != "requested":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Order does not have a pending refund request (current state: '{order.return_status}').",
        )

    order.return_status = payload.decision
    if payload.decision == "approved":
        issue_simulated_refund_if_needed(db, order)

    resolve_order_reminders(db, order.id, reminder_type="pending_refund")
    db.commit()
    db.refresh(order)
    return serialize_order(order)


@router.get("/orders/{order_id}/payments", response_model=List[PaymentLedgerResponse])
def get_order_payments(
    order_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return payment and refund ledger entries for an authorized customer or owner."""
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")

    is_customer = current_user.role == "customer" and order.customer_id == current_user.id
    is_owner = False
    if current_user.role == "owner":
        is_owner = (
            db.query(Restaurant)
            .filter(Restaurant.id == order.restaurant_id, Restaurant.owner_id == current_user.id)
            .first()
            is not None
        )

    if not (is_customer or is_owner):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to inspect payment records for this order.",
        )

    return (
        db.query(PaymentLedger)
        .filter(PaymentLedger.order_id == order.id)
        .order_by(PaymentLedger.created_at.asc())
        .all()
    )
