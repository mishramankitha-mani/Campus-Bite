# Campus Byte — Stage 2 Backend & Database Verification Report

**Date:** 2026-12-12  
**Backend Stack:** Python 3.14.7, FastAPI 0.168.0, Uvicorn 0.56.0, SQLAlchemy 2.1.10, Pydantic 2.14.4, PyJWT 2.15.1, Bcrypt 5.1.0, `psycopg2-binary` 2.9.13, `google-genai` 3.9.0, Pytest 9.2.0

---

## 1. Environment & Dependency Resolution

### Python 3.14.7 Wheel Fix
- Running `pip install -r backend/requirements.txt` with `psycopg2-binary==2.9.10` failed because `2.9.10` has no prebuilt wheel for Python 3.14 (`cp314`) and attempted a source build without `pg_config`.
- Updated `backend/requirements.txt` to minimum version bounds (`>=`) matching the verified architecture (`psycopg2-binary>=2.9.11`, `fastapi>=0.115.6`, `sqlalchemy>=2.0.36`, etc.). All binary wheels installed cleanly into `backend/.venv`.

### Environment Secrets Audit (No Secrets Displayed)
- Checked environment variables and `backend/.env`:
  - `DATABASE_URL`: **Configured** (Supabase PostgreSQL Pooler connected; `PostgreSQL 17.12` verified).
  - `GEMINI_API_KEY`: **Configured** (`ai_configured: true`; verified with `gemini-3.5-flash`).
  - `JWT_SECRET`: **Generated securely** into local gitignored `backend/.env` using `secrets.token_hex(32)` (never printed or committed).

### Supabase DSN & Model Fixes Applied During Live Verification
1. **Supabase Pooler URI Normalization (`backend/app/core/config.py`):**
   - `psycopg2` rejected `?pgbouncer=true` from Supabase pooler URIs and failed DNS parsing when a database password contained an unencoded `@` character.
   - Updated `Settings.normalized_database_url` to strip Prisma-only query parameters (`pgbouncer`, `connection_limit`), safely URL-encode unencoded special characters in the password portion, convert `postgresql://` to `postgresql+psycopg2://`, and enforce `?sslmode=require` on Supabase hosts.
   - *(Reminder: when pasting `DATABASE_URL` into Render dashboard environment variables, URL-encoding special characters like `@` -> `%40` is still good practice.)*
2. **Gemini Model Update (`config.py`, `.env.example`, `backend/.env.example`, `server.ts`):**
   - Live probe revealed `gemini-2.5-flash` returned `404 NOT_FOUND` for this API key. Verified available models via `client.models.list()` and updated default `GEMINI_MODEL` to `gemini-3.5-flash`, which succeeded with `200 OK`.

---

## 2. Architecture & Schema Verification Summary

- **Database Schema (`backend/app/models/models.py`):** Verified all 8 mandatory tables (`users`, `restaurants`, `menu_items`, `orders`, `order_items`, `reviews`, `payment_ledger`, `admin_reminder_log`) plus `refresh_tokens` and `ai_request_logs` with PKs, FKs, check constraints (`price > 0`, `quantity > 0`, `rating 1..5`, valid roles/statuses), unique constraints (`users.email`, `(order_id, customer_id)` on `reviews`, `payment_ledger.transaction_reference`), indexes, `Numeric(10, 2)` monetary types, and UTC timestamps.
- **Stage 2 Fixes Applied:**
  1. **Enriched API Response Schemas (`schemas.py`, `order_service.py`, `restaurants.py`, `reviews_refunds.py`, `orders.py`, `owner.py`, `delivery.py`):** Added `restaurant_name`, `restaurant_address`, `customer_name`, `delivery_partner_name`, `has_review`, `review_rating` to `OrderResponse` using `joinedload` (preventing N+1 queries); added computed `average_rating`, `review_count`, `dish_count` to `RestaurantResponse`; added `customer_name` to `ReviewResponse`; added `remaining_quota` and `metrics` to `AIOrderAnalysisResponse`.
  2. **AI Endpoint Hardening (`ai.py`, `ai_service.py`, `rate_limiter.py`, `dependencies.py`):** Added hourly rate limiting (`enforce_ai_rate_limit` for authenticated users, `enforce_guest_ai_rate_limit` per IP for guests) to `POST /ai/recommend` and fixed `_is_non_veg_dish()` regex filtering so `veg` mode excludes chicken/meat dishes across all restaurants.
  3. **CORS Update (`config.py`, `backend/.env.example`):** Added Vite origins (`http://localhost:5173`, `http://127.0.0.1:5173`, `http://localhost:3000`) alongside `5500`.
  4. **Pytest Windows Teardown Fix (`tests/test_api.py`):** Added `engine.dispose()` before deleting `test_campus_byte.db` to prevent `WinError 32` file-lock failures on Windows.

---

## 3. Live Verification Evidence

### Automated Pytest (`backend/.venv/Scripts/python.exe -m pytest -v`)
- `test_root_and_health` — **PASSED**
- `test_auth_register_duplicate_refresh_logout` — **PASSED**
- `test_full_order_lifecycle_review_and_refund` — **PASSED** (verified enriched `customer_name`, `has_review`, `restaurant_name`, state machine, review, refund, and payment ledger)
- `test_ai_orders_and_rate_limit_11th_request` — **PASSED** (verified 10 requests succeed and 11th returns HTTP `429` with `Retry-After`)
- **Result:** `4 passed in 14.11s` (isolated SQLite test DB).

### Live FastAPI Uvicorn + Supabase PostgreSQL + Gemini Probe (`http://127.0.0.1:8000`)
- Direct SQLAlchemy probe -> **`PostgreSQL 17.12 on aarch64-unknown-linux-gnu`** connected cleanly.
- `GET /` -> `200 OK`
- `GET /health` -> `200 OK` (`status: "healthy"`, `database: "connected"`, `database_backend: "postgresql"`, `ai_configured: true`, `gemini_model: "gemini-3.5-flash"`)
- `GET /docs` -> `200 OK` (`swagger_ui=True`) & `GET /redoc` -> `200 OK` & `GET /openapi.json` -> `200 OK` (`32` paths)
- `GET /restaurants?limit=20` -> `200 OK` (`8` restaurants seeded idempotently on Supabase)
- `POST /auth/login` (`customer@campus.demo`) -> `200 OK`
- `POST /ai/orders` (`summary`) -> `200 OK` (`orders_analyzed: 3`, `gross: 1010.0`, `net: 1010.0`, `remaining_quota: 8`)
- `POST /ai/orders` (`insights`) -> `200 OK` (`orders_analyzed: 3`, `remaining_quota: 7`)
- `POST /ai/recommend` (`veg`, max ₹150) -> `200 OK` (recommended `Dosa Point`, 3 dishes, `remaining_quota: 6`)

**Stage 2 Status:** **PASS** — FastAPI, Swagger, Supabase PostgreSQL 17.12, and Gemini `gemini-3.5-flash` are all live and verified.
