"""Comprehensive pytest suite for Campus Byte FastAPI backend."""

import os
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

# Use isolated local SQLite DB for automated test runs
os.environ["DATABASE_URL"] = "sqlite:///./test_campus_byte.db"
os.environ["JWT_SECRET"] = "pytest-isolated-secret-key-32-bytes-minimum"
os.environ["GEMINI_API_KEY"] = "test-mock-key-for-unit-tests"
os.environ["AI_REQUEST_PER_HOUR"] = "10"

from app.main import app  # noqa: E402
from app.db.session import Base, SessionLocal, engine  # noqa: E402
from app.db.seed import seed_database  # noqa: E402


@pytest.fixture(scope="module")
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    with TestClient(app) as c:
        yield c

    Base.metadata.drop_all(bind=engine)
    if os.path.exists("test_campus_byte.db"):
        os.remove("test_campus_byte.db")


def _login(client: TestClient, email: str, password: str = "password123") -> dict:
    res = client.post("/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()


def test_root_and_health(client: TestClient):
    r_root = client.get("/")
    assert r_root.status_code == 200
    assert r_root.json()["status"] == "running"

    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert r_health.json()["database"] == "connected"


def test_auth_register_duplicate_refresh_logout(client: TestClient):
    reg = client.post(
        "/auth/register",
        json={
            "full_name": "Meera Kulkarni",
            "email": "meera@campus.edu",
            "password": "StrongPassword1!",
        },
    )
    assert reg.status_code == 201
    data = reg.json()
    assert data["user"]["role"] == "customer"

    # Duplicate email must return 409
    dup = client.post(
        "/auth/register",
        json={
            "full_name": "Meera Duplicate",
            "email": "meera@campus.edu",
            "password": "StrongPassword1!",
        },
    )
    assert dup.status_code == 409

    # Refresh token rotation
    ref = client.post("/auth/refresh", json={"refresh_token": data["refresh_token"]})
    assert ref.status_code == 200
    new_tokens = ref.json()

    # Reusing the old rotated refresh token must fail
    reuse = client.post("/auth/refresh", json={"refresh_token": data["refresh_token"]})
    assert reuse.status_code == 401

    # Logout revokes active refresh token
    logout = client.post(
        "/auth/logout",
        json={"refresh_token": new_tokens["refresh_token"]},
        headers={"Authorization": f"Bearer {new_tokens['access_token']}"},
    )
    assert logout.status_code == 200


def test_full_order_lifecycle_review_and_refund(client: TestClient):
    cust = _login(client, "customer@campus.demo")
    owner = _login(client, "owner@campus.demo")
    delivery = _login(client, "delivery@campus.demo")

    cust_headers = {"Authorization": f"Bearer {cust['access_token']}"}
    owner_headers = {"Authorization": f"Bearer {owner['access_token']}"}
    deliv_headers = {"Authorization": f"Bearer {delivery['access_token']}"}

    # Browse restaurants & menu
    rests = client.get("/restaurants").json()["items"]
    assert len(rests) >= 2
    rest_id = rests[0]["id"]
    menu = client.get(f"/restaurants/{rest_id}/menu").json()["items"]
    available_item = next(m for m in menu if m["is_available"])
    unavailable_item = next((m for m in menu if not m["is_available"]), None)

    # Reject unavailable item
    if unavailable_item:
        bad = client.post(
            "/orders",
            json={
                "restaurant_id": rest_id,
                "delivery_address": "Hostel C, Room 101",
                "items": [{"menu_item_id": unavailable_item["id"], "quantity": 1}],
            },
            headers=cust_headers,
        )
        assert bad.status_code == 400

    # Place valid order
    created = client.post(
        "/orders",
        json={
            "restaurant_id": rest_id,
            "delivery_address": "Hostel C, Room 101",
            "items": [{"menu_item_id": available_item["id"], "quantity": 2}],
        },
        headers=cust_headers,
    )
    assert created.status_code == 201
    order = created.json()
    order_id = order["id"]
    assert float(order["subtotal"]) == pytest.approx(float(available_item["price"]) * 2)

    # Customer updates address while 'placed'
    addr_res = client.patch(
        f"/orders/{order_id}/address",
        json={"delivery_address": "Hostel C, Room 205"},
        headers=cust_headers,
    )
    assert addr_res.status_code == 200
    assert addr_res.json()["delivery_address"] == "Hostel C, Room 205"

    # Owner advances placed -> accepted -> preparing -> ready -> assigned
    for st in ("accepted", "preparing", "ready"):
        r = client.patch(
            f"/orders/{order_id}/status",
            json={"status": st},
            headers=owner_headers,
        )
        assert r.status_code == 200, r.text

    # Customer can no longer cancel after acceptance
    late_cancel = client.post(f"/orders/{order_id}/cancel", headers=cust_headers)
    assert late_cancel.status_code == 400

    assign = client.post(
        f"/orders/{order_id}/assign",
        json={"delivery_partner_id": delivery["user"]["id"]},
        headers=owner_headers,
    )
    assert assign.status_code == 200
    assert assign.json()["status"] == "assigned"

    # Delivery partner completes delivery
    for st in ("out_for_delivery", "delivered"):
        d = client.patch(
            f"/delivery/orders/{order_id}/status",
            json={"status": st},
            headers=deliv_headers,
        )
        assert d.status_code == 200

    # Customer submits review (1 allowed, duplicate rejected with 409)
    rev1 = client.post(
        f"/orders/{order_id}/review",
        json={"rating": 5, "comment": "Fresh and hot!"},
        headers=cust_headers,
    )
    assert rev1.status_code == 201
    rev2 = client.post(
        f"/orders/{order_id}/review",
        json={"rating": 4, "comment": "Duplicate attempt"},
        headers=cust_headers,
    )
    assert rev2.status_code == 409

    # Customer requests refund, owner approves, payment ledger records refund
    req_ref = client.post(
        f"/orders/{order_id}/return",
        json={"reason": "Packaging spilled during transit"},
        headers=cust_headers,
    )
    assert req_ref.status_code == 200

    app_ref = client.patch(
        f"/orders/{order_id}/return",
        json={"decision": "approved"},
        headers=owner_headers,
    )
    assert app_ref.status_code == 200
    assert app_ref.json()["payment_status"] == "refunded"

    payments = client.get(f"/orders/{order_id}/payments", headers=cust_headers).json()
    assert len(payments) == 2
    assert {p["transaction_type"] for p in payments} == {"payment", "refund"}


def test_ai_orders_and_rate_limit_11th_request(client: TestClient):
    cust = _login(client, "customer@campus.demo")
    headers = {"Authorization": f"Bearer {cust['access_token']}"}

    mock_result = {
        "type": "summary",
        "orders_analyzed": 2,
        "response": "Analyzed 2 orders totaling INR 600 gross / INR 600 net.",
    }
    with patch("app.api.routes.ai.generate_customer_ai_analysis", return_value=mock_result):
        for _ in range(10):
            res = client.post("/ai/orders", json={"type": "summary"}, headers=headers)
            assert res.status_code == 200

        # 11th request within the same hour MUST return HTTP 429 with Retry-After
        blocked = client.post("/ai/orders", json={"type": "summary"}, headers=headers)
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
