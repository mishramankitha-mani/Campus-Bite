"""Comprehensive QA, business-rule, and security pytest suite for Campus Byte FastAPI backend."""

from datetime import datetime, timedelta, timezone
from decimal import Decimal
import os
from unittest.mock import MagicMock, patch
import jwt
import pytest
from fastapi.testclient import TestClient

# Strictly use isolated local SQLite DB for automated test runs (never touches Supabase)
os.environ["DATABASE_URL"] = "sqlite:///./test_campus_byte.db"
os.environ["JWT_SECRET"] = "pytest-isolated-secret-key-32-bytes-minimum"
os.environ["GEMINI_API_KEY"] = "test-mock-key-for-unit-tests"
os.environ["AI_REQUEST_PER_HOUR"] = "10"

from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.seed import seed_database  # noqa: E402
from app.db.session import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.models import Order, PaymentLedger, Restaurant, User  # noqa: E402


@pytest.fixture(scope="module")
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
        # Seed a second independent owner, restaurant, and delivery partner for cross-tenant IDOR tests
        owner2 = User(
            full_name="Second Owner",
            email="owner2@campus.demo",
            hashed_password=hash_password("password123"),
            role="owner",
        )
        delivery2 = User(
            full_name="Second Rider",
            email="delivery2@campus.demo",
            hashed_password=hash_password("password123"),
            role="delivery",
        )
        db.add_all([owner2, delivery2])
        db.flush()
        rest2 = Restaurant(
            owner_id=owner2.id,
            name="Owner2 Cafe",
            description="Isolated second owner restaurant",
            address="Block Z",
            contact_number="+91-90000-00001",
            is_open=True,
        )
        db.add(rest2)
        db.commit()
    finally:
        db.close()

    with TestClient(app) as c:
        yield c

    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if os.path.exists("test_campus_byte.db"):
        os.remove("test_campus_byte.db")


def _login(client: TestClient, email: str, password: str = "password123") -> dict:
    res = client.post("/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return res.json()


def _headers(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_01_root_and_health(client: TestClient):
    r_root = client.get("/")
    assert r_root.status_code == 200
    assert r_root.json()["status"] == "running"

    r_health = client.get("/health")
    assert r_health.status_code == 200
    assert r_health.json()["database"] == "connected"
    assert r_health.json()["database_backend"] == "sqlite"

    assert client.get("/docs").status_code == 200


def test_02_registration_privilege_escalation_ignored_and_duplicate_email(client: TestClient):
    reg = client.post(
        "/auth/register",
        json={
            "full_name": "Meera Kulkarni",
            "email": "meera@campus.edu",
            "password": "StrongPassword1!",
            "role": "owner",  # Attempt privilege escalation; must be ignored
        },
    )
    assert reg.status_code == 201
    data = reg.json()
    assert data["user"]["role"] == "customer"

    dup = client.post(
        "/auth/register",
        json={
            "full_name": "Meera Duplicate",
            "email": "meera@campus.edu",
            "password": "StrongPassword1!",
        },
    )
    assert dup.status_code == 409


def test_03_login_invalid_password_and_unknown_email(client: TestClient):
    bad_pw = client.post(
        "/auth/login",
        json={"email": "customer@campus.demo", "password": "wrongpassword"},
    )
    assert bad_pw.status_code == 401

    unknown = client.post(
        "/auth/login",
        json={"email": "nobody@campus.demo", "password": "password123"},
    )
    assert unknown.status_code == 401


def test_04_jwt_unauthorized_expired_tampered_and_wrong_type(client: TestClient):
    # Missing Authorization header
    assert client.get("/auth/me").status_code == 401
    assert client.get("/orders/my").status_code == 401

    # Tampered signature
    cust = _login(client, "customer@campus.demo")
    tampered = cust["access_token"][:-4] + "ABCD"
    assert client.get("/auth/me", headers=_headers(tampered)).status_code == 401

    # Expired access token
    past = datetime.now(timezone.utc) - timedelta(minutes=5)
    expired_token = jwt.encode(
        {
            "sub": str(cust["user"]["id"]),
            "role": "customer",
            "type": "access",
            "exp": int(past.timestamp()),
        },
        settings.JWT_SECRET,
        algorithm=settings.JWT_ALGORITHM,
    )
    assert client.get("/auth/me", headers=_headers(expired_token)).status_code == 401

    # Refresh token rejected as Bearer access token; access token rejected at /auth/refresh
    assert client.get("/auth/me", headers=_headers(cust["refresh_token"])).status_code == 401
    assert client.post("/auth/refresh", json={"refresh_token": cust["access_token"]}).status_code == 401


def test_05_refresh_rotation_and_logout_revocation(client: TestClient):
    reg = client.post(
        "/auth/register",
        json={
            "full_name": "Token User",
            "email": "tokens@campus.edu",
            "password": "StrongPassword1!",
        },
    ).json()

    ref = client.post("/auth/refresh", json={"refresh_token": reg["refresh_token"]})
    assert ref.status_code == 200
    rotated = ref.json()

    # Old refresh token cannot be reused
    assert client.post("/auth/refresh", json={"refresh_token": reg["refresh_token"]}).status_code == 401

    # Logout revokes active refresh token
    out = client.post(
        "/auth/logout",
        json={"refresh_token": rotated["refresh_token"]},
        headers=_headers(rotated["access_token"]),
    )
    assert out.status_code == 200
    assert client.post("/auth/refresh", json={"refresh_token": rotated["refresh_token"]}).status_code == 401


def test_06_rbac_and_cross_user_idor_isolation(client: TestClient):
    cust1 = _login(client, "customer@campus.demo")
    cust2 = _login(client, "meera@campus.edu", "StrongPassword1!")
    owner1 = _login(client, "owner@campus.demo")
    owner2 = _login(client, "owner2@campus.demo")
    deliv1 = _login(client, "delivery@campus.demo")
    deliv2 = _login(client, "delivery2@campus.demo")

    # Wrong roles blocked with 403
    assert client.get("/owner/orders", headers=_headers(cust1["access_token"])).status_code == 403
    assert client.get("/delivery/orders", headers=_headers(cust1["access_token"])).status_code == 403
    assert client.get("/orders/my", headers=_headers(owner1["access_token"])).status_code == 403
    assert client.get("/orders/my", headers=_headers(deliv1["access_token"])).status_code == 403
    assert client.post(
        "/menu-items",
        json={"name": "Hack Dish", "description": "x", "price": 50},
        headers=_headers(cust1["access_token"]),
    ).status_code == 403

    # Owner2 cannot modify Owner1's restaurant or menu items
    rest1_id = client.get("/restaurants").json()["items"][0]["id"]
    menu1_id = client.get(f"/restaurants/{rest1_id}/menu").json()["items"][0]["id"]
    assert (
        client.patch(
            f"/restaurants/{rest1_id}",
            json={"name": "Hijacked"},
            headers=_headers(owner2["access_token"]),
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/menu-items/{menu1_id}",
            json={"price": 1},
            headers=_headers(owner2["access_token"]),
        ).status_code
        == 403
    )

    # Customer1 creates order; Customer2, Owner2, Delivery2 cannot read or mutate it
    order = client.post(
        "/orders",
        json={
            "restaurant_id": rest1_id,
            "delivery_address": "Hostel A, Room 12",
            "items": [{"menu_item_id": menu1_id, "quantity": 1}],
        },
        headers=_headers(cust1["access_token"]),
    ).json()
    oid = order["id"]

    assert client.get(f"/orders/{oid}", headers=_headers(cust2["access_token"])).status_code == 403
    assert client.get(f"/orders/{oid}", headers=_headers(owner2["access_token"])).status_code == 403
    assert client.get(f"/orders/{oid}", headers=_headers(deliv2["access_token"])).status_code == 403
    assert (
        client.patch(
            f"/orders/{oid}/address",
            json={"delivery_address": "Hijack Street"},
            headers=_headers(cust2["access_token"]),
        ).status_code
        == 403
    )
    assert client.post(f"/orders/{oid}/cancel", headers=_headers(cust2["access_token"])).status_code == 403
    assert client.get(f"/orders/{oid}/payments", headers=_headers(cust2["access_token"])).status_code == 403
    assert (
        client.patch(
            f"/orders/{oid}/status",
            json={"status": "accepted"},
            headers=_headers(owner2["access_token"]),
        ).status_code
        == 403
    )
    assert (
        client.patch(
            f"/delivery/orders/{oid}/status",
            json={"status": "out_for_delivery"},
            headers=_headers(deliv2["access_token"]),
        ).status_code
        == 403
    )


def test_07_checkout_validation_price_tampering_and_rollback(client: TestClient):
    cust = _login(client, "customer@campus.demo")
    owner = _login(client, "owner@campus.demo")
    ch = _headers(cust["access_token"])
    oh = _headers(owner["access_token"])

    rests = client.get("/restaurants").json()["items"]
    r1_id = rests[0]["id"]
    r2_id = rests[1]["id"]
    m1 = client.get(f"/restaurants/{r1_id}/menu").json()["items"][0]
    m2 = client.get(f"/restaurants/{r2_id}/menu").json()["items"][0]

    # Empty cart
    assert (
        client.post(
            "/orders",
            json={"restaurant_id": r1_id, "delivery_address": "Hostel B, 101", "items": []},
            headers=ch,
        ).status_code
        == 422
    )

    # Invalid quantities (0 and 51)
    assert (
        client.post(
            "/orders",
            json={
                "restaurant_id": r1_id,
                "delivery_address": "Hostel B, 101",
                "items": [{"menu_item_id": m1["id"], "quantity": 0}],
            },
            headers=ch,
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/orders",
            json={
                "restaurant_id": r1_id,
                "delivery_address": "Hostel B, 101",
                "items": [{"menu_item_id": m1["id"], "quantity": 51}],
            },
            headers=ch,
        ).status_code
        == 422
    )

    # Mixed restaurant cart -> 400 and rollback (no partial order persisted)
    db = SessionLocal()
    before_count = db.query(Order).count()
    before_ledger = db.query(PaymentLedger).count()
    db.close()

    mixed = client.post(
        "/orders",
        json={
            "restaurant_id": r1_id,
            "delivery_address": "Hostel B, 101",
            "items": [
                {"menu_item_id": m1["id"], "quantity": 1},
                {"menu_item_id": m2["id"], "quantity": 1},
            ],
        },
        headers=ch,
    )
    assert mixed.status_code == 400

    db = SessionLocal()
    assert db.query(Order).count() == before_count
    assert db.query(PaymentLedger).count() == before_ledger
    db.close()

    # Unavailable item rejected with 400
    client.patch(f"/menu-items/{m1['id']}/availability", json={"is_available": False}, headers=oh)
    unavail = client.post(
        "/orders",
        json={
            "restaurant_id": r1_id,
            "delivery_address": "Hostel B, 101",
            "items": [{"menu_item_id": m1["id"], "quantity": 1}],
        },
        headers=ch,
    )
    assert unavail.status_code == 400
    client.patch(f"/menu-items/{m1['id']}/availability", json={"is_available": True}, headers=oh)

    # Client-side price tampering ignored: backend computes authoritative DB subtotal
    tampered = client.post(
        "/orders",
        json={
            "restaurant_id": r1_id,
            "delivery_address": "Hostel B, 101",
            "subtotal": 1.00,
            "items": [{"menu_item_id": m1["id"], "quantity": 2, "unit_price": 0.01}],
        },
        headers=ch,
    )
    assert tampered.status_code == 201
    assert float(tampered.json()["subtotal"]) == pytest.approx(float(m1["price"]) * 2)


def test_08_order_lifecycle_invalid_transitions_and_cancellations(client: TestClient):
    cust = _login(client, "customer@campus.demo")
    owner = _login(client, "owner@campus.demo")
    deliv = _login(client, "delivery@campus.demo")
    ch, oh, dh = _headers(cust["access_token"]), _headers(owner["access_token"]), _headers(deliv["access_token"])

    rest_id = client.get("/restaurants").json()["items"][0]["id"]
    dish = client.get(f"/restaurants/{rest_id}/menu").json()["items"][0]

    # Order A: customer cancels while 'placed' -> simulated refund
    oa = client.post(
        "/orders",
        json={
            "restaurant_id": rest_id,
            "delivery_address": "Hostel D, 204",
            "items": [{"menu_item_id": dish["id"], "quantity": 1}],
        },
        headers=ch,
    ).json()
    ca = client.post(f"/orders/{oa['id']}/cancel", headers=ch)
    assert ca.status_code == 200
    assert ca.json()["status"] == "cancelled"
    assert ca.json()["payment_status"] == "refunded"
    # Terminal state cannot be reopened or cancelled twice
    assert client.post(f"/orders/{oa['id']}/cancel", headers=ch).status_code == 400
    assert client.patch(f"/orders/{oa['id']}/status", json={"status": "accepted"}, headers=oh).status_code == 400

    # Order B: test invalid transitions + owner cancellation
    ob = client.post(
        "/orders",
        json={
            "restaurant_id": rest_id,
            "delivery_address": "Hostel D, 205",
            "items": [{"menu_item_id": dish["id"], "quantity": 1}],
        },
        headers=ch,
    ).json()
    ob_id = ob["id"]
    # Invalid skip placed -> ready
    assert client.patch(f"/orders/{ob_id}/status", json={"status": "ready"}, headers=oh).status_code == 400
    # Cannot assign delivery partner while placed
    assert client.post(f"/orders/{ob_id}/assign", json={"delivery_partner_id": deliv["user"]["id"]}, headers=oh).status_code == 400
    # Owner accepts, then cancels -> refund issued
    assert client.patch(f"/orders/{ob_id}/status", json={"status": "accepted"}, headers=oh).status_code == 200
    assert client.patch(f"/orders/{ob_id}/status", json={"status": "cancelled"}, headers=oh).status_code == 200
    assert len(client.get(f"/orders/{ob_id}/payments", headers=oh).json()) == 2

    # Order C: full flow + premature review blocked
    oc = client.post(
        "/orders",
        json={
            "restaurant_id": rest_id,
            "delivery_address": "Hostel D, 206",
            "items": [{"menu_item_id": dish["id"], "quantity": 1}],
        },
        headers=ch,
    ).json()
    oc_id = oc["id"]
    assert client.post(f"/orders/{oc_id}/review", json={"rating": 5, "comment": "Too early"}, headers=ch).status_code == 400
    assert client.post(f"/orders/{oc_id}/return", json={"reason": "Too early refund"}, headers=ch).status_code == 400

    for st in ("accepted", "preparing", "ready"):
        assert client.patch(f"/orders/{oc_id}/status", json={"status": st}, headers=oh).status_code == 200
    assert client.post(f"/orders/{oc_id}/assign", json={"delivery_partner_id": deliv["user"]["id"]}, headers=oh).status_code == 200
    # Owner cannot mark out_for_delivery; only assigned delivery partner can
    assert client.patch(f"/orders/{oc_id}/status", json={"status": "out_for_delivery"}, headers=oh).status_code == 400
    assert client.patch(f"/delivery/orders/{oc_id}/status", json={"status": "out_for_delivery"}, headers=dh).status_code == 200
    # Owner cannot cancel after out_for_delivery
    assert client.patch(f"/orders/{oc_id}/status", json={"status": "cancelled"}, headers=oh).status_code == 400
    assert client.patch(f"/delivery/orders/{oc_id}/status", json={"status": "delivered"}, headers=dh).status_code == 200


def test_09_historical_price_snapshot_and_menu_crud_xss_guard(client: TestClient):
    cust = _login(client, "customer@campus.demo")
    owner = _login(client, "owner@campus.demo")
    ch, oh = _headers(cust["access_token"]), _headers(owner["access_token"])

    rest_id = client.get("/restaurants").json()["items"][0]["id"]
    # Reject unsafe javascript: image_url
    bad_img = client.post(
        "/menu-items",
        json={"restaurant_id": rest_id, "name": "Bad Img", "description": "x", "price": 99, "image_url": "javascript:alert(1)"},
        headers=oh,
    )
    assert bad_img.status_code == 422

    # Create item at INR 100, place order, then update price to INR 250 and soft-delete
    created_dish = client.post(
        "/menu-items",
        json={"restaurant_id": rest_id, "name": "Snapshot Special", "description": "Original", "price": 100.00},
        headers=oh,
    )
    assert created_dish.status_code == 201
    dish_id = created_dish.json()["id"]

    order = client.post(
        "/orders",
        json={
            "restaurant_id": rest_id,
            "delivery_address": "CS Block",
            "items": [{"menu_item_id": dish_id, "quantity": 2}],
        },
        headers=ch,
    ).json()
    assert float(order["subtotal"]) == pytest.approx(200.00)

    upd = client.patch(f"/menu-items/{dish_id}", json={"name": "Renamed Special", "price": 250.00}, headers=oh)
    assert upd.status_code == 200
    assert client.delete(f"/menu-items/{dish_id}", headers=oh).status_code == 200

    # Archived item no longer appears in public menu, while historical order keeps INR 100 & original name
    public_menu_ids = [m["id"] for m in client.get(f"/restaurants/{rest_id}/menu?limit=100").json()["items"]]
    assert dish_id not in public_menu_ids

    fetched_order = client.get(f"/orders/{order['id']}", headers=ch).json()
    assert fetched_order["items"][0]["item_name"] == "Snapshot Special"
    assert float(fetched_order["items"][0]["unit_price"]) == pytest.approx(100.00)
    assert float(fetched_order["subtotal"]) == pytest.approx(200.00)


def test_10_reviews_and_refund_approval_rejection_and_duplicate_prevention(client: TestClient):
    cust = _login(client, "customer@campus.demo")
    owner = _login(client, "owner@campus.demo")
    deliv = _login(client, "delivery@campus.demo")
    ch, oh, dh = _headers(cust["access_token"]), _headers(owner["access_token"]), _headers(deliv["access_token"])

    rest_id = client.get("/restaurants").json()["items"][0]["id"]
    dish = client.get(f"/restaurants/{rest_id}/menu").json()["items"][0]

    def _deliver_order():
        o = client.post(
            "/orders",
            json={"restaurant_id": rest_id, "delivery_address": "Hostel E", "items": [{"menu_item_id": dish["id"], "quantity": 1}]},
            headers=ch,
        ).json()
        oid = o["id"]
        for st in ("accepted", "preparing", "ready"):
            client.patch(f"/orders/{oid}/status", json={"status": st}, headers=oh)
        client.post(f"/orders/{oid}/assign", json={"delivery_partner_id": deliv["user"]["id"]}, headers=oh)
        client.patch(f"/delivery/orders/{oid}/status", json={"status": "out_for_delivery"}, headers=dh)
        client.patch(f"/delivery/orders/{oid}/status", json={"status": "delivered"}, headers=dh)
        return oid

    # Delivered Order 1: review validation + duplicate review 409 + refund rejection keeps payment
    oid1 = _deliver_order()
    assert client.post(f"/orders/{oid1}/review", json={"rating": 6, "comment": "Invalid"}, headers=ch).status_code == 422
    rev = client.post(f"/orders/{oid1}/review", json={"rating": 5, "comment": "Great!"}, headers=ch)
    assert rev.status_code == 201
    assert client.post(f"/orders/{oid1}/review", json={"rating": 4, "comment": "Dup"}, headers=ch).status_code == 409

    assert client.post(f"/orders/{oid1}/return", json={"reason": "Minor packaging dent"}, headers=ch).status_code == 200
    assert client.post(f"/orders/{oid1}/return", json={"reason": "Duplicate req"}, headers=ch).status_code == 409
    rej = client.patch(f"/orders/{oid1}/return", json={"decision": "rejected"}, headers=oh)
    assert rej.status_code == 200
    assert rej.json()["payment_status"] == "paid"
    assert len(client.get(f"/orders/{oid1}/payments", headers=ch).json()) == 1

    # Delivered Order 2: refund approval creates refund ledger entry and prevents double approval
    oid2 = _deliver_order()
    client.post(f"/orders/{oid2}/return", json={"reason": "Wrong item delivered"}, headers=ch)
    app_ref = client.patch(f"/orders/{oid2}/return", json={"decision": "approved"}, headers=oh)
    assert app_ref.status_code == 200
    assert app_ref.json()["payment_status"] == "refunded"
    assert client.patch(f"/orders/{oid2}/return", json={"decision": "approved"}, headers=oh).status_code == 400
    assert len(client.get(f"/orders/{oid2}/payments", headers=ch).json()) == 2


def test_11_ai_auth_isolation_failure_handling_and_rate_limits(client: TestClient):
    cust1 = _login(client, "customer@campus.demo")
    cust2 = _login(client, "meera@campus.edu", "StrongPassword1!")
    owner = _login(client, "owner@campus.demo")

    # Unauthenticated and non-customer roles rejected
    assert client.post("/ai/orders", json={"type": "summary"}).status_code == 401
    assert client.post("/ai/orders", json={"type": "summary"}, headers=_headers(owner["access_token"])).status_code == 403

    # Customer with 0 orders returns safe empty message without failing
    empty_ai = client.post("/ai/orders", json={"type": "summary"}, headers=_headers(cust2["access_token"]))
    assert empty_ai.status_code == 200
    assert empty_ai.json()["orders_analyzed"] == 0

    # External Gemini failure returns 503 (never fabricated success)
    with patch("app.services.ai_service.genai.Client") as mock_client_cls:
        mock_instance = MagicMock()
        mock_instance.models.generate_content.side_effect = RuntimeError("Upstream provider timeout")
        mock_client_cls.return_value = mock_instance
        fail_res = client.post("/ai/orders", json={"type": "summary"}, headers=_headers(cust1["access_token"]))
        assert fail_res.status_code == 503

    # Customer1 hits 10/hr quota (1 failure log + 9 more = 10), 11th returns 429; Customer2 still allowed
    mock_result = {
        "type": "summary",
        "orders_analyzed": 5,
        "metrics": {"gross_order_value_inr": 900.0, "refunded_total_inr": 0.0, "net_spending_inr": 900.0},
        "response": "Analyzed 5 orders.",
    }
    with patch("app.api.routes.ai.generate_customer_ai_analysis", return_value=mock_result):
        for _ in range(9):
            ok = client.post("/ai/orders", json={"type": "summary"}, headers=_headers(cust1["access_token"]))
            assert ok.status_code == 200

        blocked = client.post("/ai/orders", json={"type": "summary"}, headers=_headers(cust1["access_token"]))
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers

        # Independent quota for Customer2 still succeeds
        c2_ok = client.post("/ai/orders", json={"type": "insights"}, headers=_headers(cust2["access_token"]))
        assert c2_ok.status_code == 200


def test_12_ai_recommend_veg_filter_and_rate_limit(client: TestClient):
    from app.services.ai_service import _is_non_veg_dish

    assert _is_non_veg_dish("Double Chicken Smash Burger", "Seared chicken patties", "Burger Point") is True
    assert _is_non_veg_dish("Kurkure Crunchy Chicken Momos", "Fried chicken momos", "Noodle & Momos Point") is True
    assert _is_non_veg_dish("Crispy Paneer Makhani Burger", "Herb paneer patty", "Burger Point") is False

    # Guest /ai/recommend returns 200 with mocked Gemini and enforces 10/hr IP rate limit
    fake_resp = MagicMock()
    fake_resp.text = '{"summary": "Try Dosa Point", "recommended_restaurant_id": 1, "recommended_restaurant_reason": "Best South Indian", "dishes": [{"menu_item_id": 1, "reason": "Crispy dosa"}]}'
    with patch("app.services.ai_service.genai.Client") as mock_client_cls:
        mock_instance = MagicMock()
        mock_instance.models.generate_content.return_value = fake_resp
        mock_client_cls.return_value = mock_instance

        for _ in range(10):
            r = client.post("/ai/recommend", json={"craving": "Crispy dosa", "dietary": "veg", "max_budget_inr": 200})
            assert r.status_code == 200

        blocked = client.post("/ai/recommend", json={"craving": "Crispy dosa", "dietary": "veg"})
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers


def test_13_sql_injection_and_input_validation_safety(client: TestClient):
    # SQL injection string in search query must be parameterized and return 0 matches safely
    sqli_search = client.get("/restaurants", params={"search": "' OR '1'='1'; DROP TABLE users;--"})
    assert sqli_search.status_code == 200
    assert sqli_search.json()["total"] == 0

    # Verify users table is intact
    cust = _login(client, "customer@campus.demo")
    assert cust["user"]["email"] == "customer@campus.demo"

    # SQL injection in login email rejected cleanly with 422 (invalid email) or 401
    sqli_login = client.post("/auth/login", json={"email": "admin@campus.demo' OR 1=1--", "password": "x"})
    assert sqli_login.status_code in (401, 422)


def test_14_database_url_normalization_handles_render_paste_formats():
    from sqlalchemy.engine.url import make_url
    from app.core.config import Settings

    cases = [
        '"postgresql://postgres.ref:p@ss#1@aws-0-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true"',
        "DATABASE_URL=postgres://postgres.ref:plainpass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres",
        "psql 'postgresql://postgres.ref:p@ss@aws-0-ap-south-1.pooler.supabase.com:5432/postgres'",
    ]
    for raw in cases:
        s = Settings(DATABASE_URL=raw)
        norm = s.normalized_database_url
        parsed = make_url(norm)
        assert parsed.drivername == "postgresql+psycopg2"
        assert parsed.host.endswith("pooler.supabase.com")
        assert "pgbouncer" not in norm
        assert "sslmode=require" in norm


