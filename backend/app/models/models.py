"""Normalized PostgreSQL database schema for Campus Byte (8 core + 2 security tables)."""

from datetime import datetime, timezone
from decimal import Decimal
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.db.session import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Table 1: users (Customer, Restaurant Owner, Delivery Partner)."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="customer", index=True)
    restaurant_id = Column(Integer, nullable=True, index=True)
    profile_image_url = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    __table_args__ = (
        CheckConstraint(
            "role IN ('customer', 'owner', 'delivery')",
            name="ck_users_valid_role",
        ),
    )

    owned_restaurants = relationship(
        "Restaurant", back_populates="owner", foreign_keys="Restaurant.owner_id"
    )
    customer_orders = relationship(
        "Order", back_populates="customer", foreign_keys="Order.customer_id"
    )
    assigned_deliveries = relationship(
        "Order",
        back_populates="delivery_partner",
        foreign_keys="Order.delivery_partner_id",
    )


class Restaurant(Base):
    """Table 2: restaurants."""

    __tablename__ = "restaurants"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    name = Column(String(150), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    address = Column(String(300), nullable=False)
    contact_number = Column(String(30), nullable=False)
    image_url = Column(String(500), nullable=True)
    is_open = Column(Boolean, default=True, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    owner = relationship("User", back_populates="owned_restaurants", foreign_keys=[owner_id])
    menu_items = relationship(
        "MenuItem", back_populates="restaurant", cascade="all, delete-orphan"
    )
    orders = relationship("Order", back_populates="restaurant")
    reviews = relationship("Review", back_populates="restaurant")


class MenuItem(Base):
    """Table 3: menu_items (supports soft deletion to preserve order history)."""

    __tablename__ = "menu_items"

    id = Column(Integer, primary_key=True, index=True)
    restaurant_id = Column(
        Integer, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String(150), nullable=False, index=True)
    description = Column(Text, nullable=False, default="")
    price = Column(Numeric(10, 2), nullable=False)
    image_url = Column(String(500), nullable=True)
    is_available = Column(Boolean, default=True, nullable=False, index=True)
    is_deleted = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at = Column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    __table_args__ = (
        CheckConstraint("price > 0", name="ck_menu_items_positive_price"),
    )

    restaurant = relationship("Restaurant", back_populates="menu_items")


class Order(Base):
    """Table 4: orders (strict state machine lifecycle)."""

    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    restaurant_id = Column(
        Integer, ForeignKey("restaurants.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    delivery_partner_id = Column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    delivery_address = Column(String(350), nullable=False)
    status = Column(String(32), nullable=False, default="placed", index=True)
    subtotal = Column(Numeric(10, 2), nullable=False, default=Decimal("0.00"))
    payment_status = Column(String(32), nullable=False, default="paid", index=True)
    return_status = Column(String(32), nullable=False, default="none", index=True)
    return_reason = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    updated_at = Column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    __table_args__ = (
        CheckConstraint("subtotal >= 0", name="ck_orders_non_negative_subtotal"),
        CheckConstraint(
            "status IN ('placed','accepted','preparing','ready','assigned','out_for_delivery','delivered','cancelled')",
            name="ck_orders_valid_status",
        ),
        CheckConstraint(
            "payment_status IN ('pending','paid','refunded','failed')",
            name="ck_orders_valid_payment_status",
        ),
        CheckConstraint(
            "return_status IN ('none','requested','approved','rejected')",
            name="ck_orders_valid_return_status",
        ),
        Index("ix_orders_customer_created", "customer_id", "created_at"),
        Index("ix_orders_restaurant_status", "restaurant_id", "status"),
    )

    customer = relationship("User", back_populates="customer_orders", foreign_keys=[customer_id])
    restaurant = relationship("Restaurant", back_populates="orders")
    delivery_partner = relationship(
        "User", back_populates="assigned_deliveries", foreign_keys=[delivery_partner_id]
    )
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")
    payments = relationship("PaymentLedger", back_populates="order", cascade="all, delete-orphan")
    review = relationship("Review", back_populates="order", uselist=False)


class OrderItem(Base):
    """Table 5: order_items (immutable price & name snapshots)."""

    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    menu_item_id = Column(
        Integer, ForeignKey("menu_items.id", ondelete="SET NULL"), nullable=True
    )
    item_name = Column(String(150), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit_price = Column(Numeric(10, 2), nullable=False)
    line_total = Column(Numeric(10, 2), nullable=False)

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_order_items_positive_qty"),
        CheckConstraint("unit_price >= 0", name="ck_order_items_non_negative_price"),
        CheckConstraint("line_total >= 0", name="ck_order_items_non_negative_total"),
    )

    order = relationship("Order", back_populates="items")


class Review(Base):
    """Table 6: reviews (1–5 stars, one review per delivered order)."""

    __tablename__ = "reviews"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    customer_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    restaurant_id = Column(
        Integer, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=False, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    __table_args__ = (
        CheckConstraint("rating >= 1 AND rating <= 5", name="ck_reviews_rating_range"),
        UniqueConstraint("order_id", "customer_id", name="uq_reviews_order_customer"),
    )

    order = relationship("Order", back_populates="review")
    restaurant = relationship("Restaurant", back_populates="reviews")
    customer = relationship("User")


class PaymentLedger(Base):
    """Table 7: payment_ledger (simulated payments & refunds; prevents duplicate refunds)."""

    __tablename__ = "payment_ledger"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    transaction_type = Column(String(32), nullable=False)  # payment | refund
    amount = Column(Numeric(10, 2), nullable=False)
    transaction_status = Column(String(32), nullable=False, default="success")
    transaction_reference = Column(String(120), nullable=False, unique=True)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    __table_args__ = (
        CheckConstraint(
            "transaction_type IN ('payment', 'refund')",
            name="ck_payment_ledger_type",
        ),
        CheckConstraint("amount >= 0", name="ck_payment_ledger_non_negative_amount"),
    )

    order = relationship("Order", back_populates="payments")


class AdminReminderLog(Base):
    """Table 8: admin_reminder_log (operational reminders for pending orders & refund requests)."""

    __tablename__ = "admin_reminder_log"

    id = Column(Integer, primary_key=True, index=True)
    restaurant_id = Column(
        Integer, ForeignKey("restaurants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True)
    reminder_type = Column(String(64), nullable=False)  # pending_order | pending_refund
    message = Column(String(400), nullable=False)
    status = Column(String(32), nullable=False, default="open", index=True)  # open | resolved
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)


class RefreshToken(Base):
    """Supporting Table 9: refresh_tokens (server-side revocation & token rotation)."""

    __tablename__ = "refresh_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(64), nullable=False, unique=True, index=True)
    jti = Column(String(64), nullable=False, unique=True)
    is_revoked = Column(Boolean, default=False, nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)


class AIRequestLog(Base):
    """Supporting Table 10: ai_request_logs (persistent per-user 10/hr AI quota)."""

    __tablename__ = "ai_request_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    request_type = Column(String(32), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)

    __table_args__ = (
        Index("ix_ai_request_logs_user_created", "user_id", "created_at"),
    )
