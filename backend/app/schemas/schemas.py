"""Pydantic v2 request and response schemas for Campus Byte API contracts."""

from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, Generic, List, Literal, Optional, TypeVar
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

T = TypeVar("T")


# --- Pagination ---
class PaginatedResponse(BaseModel, Generic[T]):
    items: List[T]
    page: int
    limit: int
    total: int


# --- Auth ---
class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: str
    role: str
    restaurant_id: Optional[int] = None
    profile_image_url: Optional[str] = None
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


# --- Restaurants & Menu ---
def _validate_safe_image_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    if not (cleaned.startswith("https://") or cleaned.startswith("http://") or cleaned.startswith("/")):
        raise ValueError("image_url must start with https://, http://, or /")
    return cleaned


class RestaurantUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    description: Optional[str] = Field(None, max_length=1000)
    address: Optional[str] = Field(None, min_length=4, max_length=300)
    contact_number: Optional[str] = Field(None, min_length=6, max_length=30)
    image_url: Optional[str] = Field(None, max_length=500)
    is_open: Optional[bool] = None

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_image_url(v)


class RestaurantResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    name: str
    description: str
    address: str
    contact_number: str
    image_url: Optional[str] = None
    is_open: bool
    average_rating: Optional[float] = None
    review_count: int = 0
    dish_count: int = 0
    created_at: datetime


class MenuItemCreate(BaseModel):
    restaurant_id: Optional[int] = None
    name: str = Field(..., min_length=2, max_length=150)
    description: str = Field(default="", max_length=1000)
    price: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    image_url: Optional[str] = Field(None, max_length=500)
    is_available: bool = True

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_image_url(v)


class MenuItemUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    description: Optional[str] = Field(None, max_length=1000)
    price: Optional[Decimal] = Field(None, gt=0, max_digits=10, decimal_places=2)
    image_url: Optional[str] = Field(None, max_length=500)
    is_available: Optional[bool] = None

    @field_validator("image_url")
    @classmethod
    def check_image_url(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_image_url(v)


class MenuItemAvailabilityUpdate(BaseModel):
    is_available: bool


class MenuItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    name: str
    description: str
    price: Decimal
    image_url: Optional[str] = None
    is_available: bool
    created_at: datetime


# --- Orders ---
class OrderItemInput(BaseModel):
    menu_item_id: int = Field(..., gt=0)
    quantity: int = Field(..., ge=1, le=50)


class OrderCreateRequest(BaseModel):
    restaurant_id: int = Field(..., gt=0)
    delivery_address: str = Field(..., min_length=5, max_length=350)
    items: List[OrderItemInput] = Field(..., min_length=1)


class OrderAddressUpdate(BaseModel):
    delivery_address: str = Field(..., min_length=5, max_length=350)


class OrderStatusUpdate(BaseModel):
    status: Literal[
        "accepted",
        "preparing",
        "ready",
        "out_for_delivery",
        "delivered",
        "cancelled",
    ]


class AssignDeliveryRequest(BaseModel):
    delivery_partner_id: int = Field(..., gt=0)


class OrderItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    menu_item_id: Optional[int] = None
    item_name: str
    quantity: int
    unit_price: Decimal
    line_total: Decimal


class OrderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    customer_id: int
    restaurant_id: int
    delivery_partner_id: Optional[int] = None
    delivery_address: str
    status: str
    subtotal: Decimal
    payment_status: str
    return_status: str
    return_reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    items: List[OrderItemResponse] = []
    restaurant_name: Optional[str] = None
    restaurant_address: Optional[str] = None
    customer_name: Optional[str] = None
    delivery_partner_name: Optional[str] = None
    has_review: bool = False
    review_rating: Optional[int] = None


# --- Reviews, Refunds, Payments, Reminders ---
class ReviewCreateRequest(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


class ReviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    customer_id: int
    restaurant_id: int
    rating: int
    comment: str
    customer_name: Optional[str] = None
    created_at: datetime


class RefundRequestCreate(BaseModel):
    reason: str = Field(..., min_length=5, max_length=600)


class RefundDecisionUpdate(BaseModel):
    decision: Literal["approved", "rejected"]


class PaymentLedgerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    order_id: int
    transaction_type: str
    amount: Decimal
    transaction_status: str
    transaction_reference: str
    created_at: datetime


class OwnerStatsResponse(BaseModel):
    restaurant_id: int
    total_orders: int
    pending_orders: int
    completed_orders: int
    cancelled_orders: int
    gross_revenue: Decimal
    refunded_amount: Decimal
    net_revenue: Decimal
    pending_refund_requests: int


class ReminderResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    restaurant_id: int
    order_id: int
    reminder_type: str
    message: str
    status: str
    created_at: datetime
    resolved_at: Optional[datetime] = None


# --- AI ---
class AIOrderAnalysisRequest(BaseModel):
    type: Literal["summary", "insights"]


class AIOrderAnalysisResponse(BaseModel):
    type: Literal["summary", "insights"]
    orders_analyzed: int
    remaining_quota: Optional[int] = None
    metrics: Optional[Dict[str, Any]] = None
    response: str


class AIRecommendRequest(BaseModel):
    craving: str = Field(..., min_length=3, max_length=260)
    dietary: Literal["all", "veg", "non_veg"] = "all"
    max_budget_inr: Optional[int] = Field(None, ge=30, le=5000)


class AIRecommendedDish(BaseModel):
    menu_item: MenuItemResponse
    restaurant: RestaurantResponse
    reason: str


class AIRecommendResponse(BaseModel):
    summary: str
    recommended_restaurant: RestaurantResponse
    recommended_restaurant_reason: str
    recommendations: List[AIRecommendedDish]
    remaining_quota: Optional[int] = None

