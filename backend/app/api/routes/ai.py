"""AI Order Summary, Personalized Insights, and Live Restaurant/Food Recommender endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.dependencies import get_optional_current_user, require_roles
from app.core.rate_limiter import enforce_ai_rate_limit, enforce_guest_ai_rate_limit
from app.db.session import get_db
from app.models.models import User
from app.schemas.schemas import (
    AIOrderAnalysisRequest,
    AIOrderAnalysisResponse,
    AIRecommendRequest,
    AIRecommendResponse,
)
from app.services.ai_service import (
    generate_customer_ai_analysis,
    generate_food_recommendations,
)

router = APIRouter(prefix="/ai", tags=["Gemini AI"])


@router.post("/orders", response_model=AIOrderAnalysisResponse)
def analyze_customer_orders(
    payload: AIOrderAnalysisRequest,
    customer: User = Depends(require_roles("customer")),
    db: Session = Depends(get_db),
):
    """
    Generate either an AI Order Summary ('summary') or Personalized Insights ('insights')
    from the customer's latest 5 orders using Google Gemini (10 requests/hour per customer).
    """
    remaining_quota = enforce_ai_rate_limit(db, user_id=customer.id, request_type=payload.type)
    result = generate_customer_ai_analysis(
        db=db,
        customer_id=customer.id,
        analysis_type=payload.type,
    )
    return AIOrderAnalysisResponse(**result, remaining_quota=remaining_quota)


@router.post("/recommend", response_model=AIRecommendResponse)
def recommend_campus_food(
    payload: AIRecommendRequest,
    request: Request,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    AI Restaurant & Food Concierge: recommends the best open campus restaurant
    and available dishes grounded in live menu prices, protected by hourly rate limiting.
    """
    if current_user is not None:
        remaining_quota = enforce_ai_rate_limit(
            db, user_id=current_user.id, request_type="recommend"
        )
    else:
        client_ip = request.client.host if request.client else "anonymous"
        remaining_quota = enforce_guest_ai_rate_limit(client_ip)

    result = generate_food_recommendations(
        db=db,
        craving=payload.craving,
        dietary=payload.dietary,
        max_budget_inr=payload.max_budget_inr,
    )
    return AIRecommendResponse(**result, remaining_quota=remaining_quota)
