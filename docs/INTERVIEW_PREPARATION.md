# Campus Byte — Technical Interview Preparation Guide

**Author:** Mani Mishra  
*(All explanations below reference the exact files, classes, and functions implemented in this repository.)*

---

### 1. Why FastAPI was selected
- FastAPI (`backend/app/main.py`) provides automatic OpenAPI 3.1 / Swagger UI (`/docs`) and ReDoc (`/redoc`) generation directly from Python type hints, built-in request/response validation via **Pydantic v2** (`backend/app/schemas/schemas.py`), clean dependency injection (`Depends(get_db)`, `Depends(get_current_user)`, `Depends(require_roles(...))` in `backend/app/api/dependencies.py`), and high performance with Uvicorn ASGI.

### 2. Why PostgreSQL (Supabase) was selected
- Restaurant ordering requires strong **ACID transactions**, foreign-key referential integrity, check constraints (`price > 0`, `quantity > 0`, `rating 1..5`), unique constraints (`(order_id, customer_id)` on `reviews`), and exact `Numeric(10, 2)` decimal precision for money (`backend/app/models/models.py`). PostgreSQL hosted on Supabase provides managed IPv4-compatible PgBouncer pooling (`5432` / `6543`) with TLS (`sslmode=require`).

### 3. Why SQLAlchemy ORM is used
- SQLAlchemy 2.x (`backend/app/db/session.py`, `models.py`) maps Python classes cleanly to PostgreSQL tables, automatically parameterizes all queries (preventing SQL injection), supports `joinedload` (`order_query_options()` in `backend/app/services/order_service.py`) to avoid N+1 queries, and provides transactional `commit()` / `rollback()` boundaries.

### 4. How JWT authentication works
- Implemented in `backend/app/core/security.py` and `backend/app/api/routes/auth.py`:
  - `create_access_token()` signs a 30-minute `HS256` JWT containing `sub` (user ID), `role`, `type="access"`, `jti`, `iat`, and `exp`.
  - `create_refresh_token()` signs a 7-day `HS256` JWT with `type="refresh"` and stores its SHA-256 hash (`hash_token_for_storage()`) in the `refresh_tokens` table.
  - `decode_token(token, expected_type)` verifies signature, expiration (`ExpiredSignatureError`), and enforces that `type` matches `'access'` or `'refresh'` so refresh tokens cannot be used as Bearer access tokens and vice versa.
  - `/auth/refresh` implements **token rotation**: it revokes the consumed refresh token (`stored.is_revoked = True`) before issuing a fresh token pair.

### 5. Why Bcrypt is used
- `hash_password()` and `verify_password()` in `backend/app/core/security.py` use `bcrypt.gensalt(rounds=12)` and `bcrypt.checkpw()`. Bcrypt is intentionally slow (adaptive work factor) and includes a unique per-password cryptographic salt, defending against rainbow tables and brute-force GPU cracking, and verifies hashes in constant time.

### 6. How role-based authorization (RBAC) works
- In `backend/app/api/dependencies.py`:
  - `get_current_user()` decodes the Bearer access token and **always queries the authoritative `User` row from PostgreSQL** (never trusting client-supplied role data).
  - `require_roles(*allowed_roles)` wraps `get_current_user()` and raises `HTTP 403 Forbidden` if `current_user.role not in allowed_roles`.
  - Public `POST /auth/register` (`auth.py`) hardcodes `role="customer"`, ignoring any `"role"` field sent in the request body.

### 7. How resource ownership is enforced (IDOR Prevention)
- Every single-resource route checks ownership after RBAC:
  - **Customer orders (`orders.py`, `reviews_refunds.py`):** `order.customer_id == customer.id`.
  - **Owner restaurants, menus, orders, refunds (`restaurants.py`, `menu.py`, `owner.py`, `reviews_refunds.py`):** `restaurant.owner_id == owner.id` or `order.restaurant_id in _get_owner_restaurant_ids(db, owner)`.
  - **Delivery partner orders (`delivery.py`):** `order.delivery_partner_id == partner.id`.
  - **Order details (`get_order_detail`) & payment ledger (`get_order_payments`):** explicitly checks whether the caller is the order's customer, the restaurant's owner, or (for order detail) the assigned delivery partner; otherwise returns `403`.

### 8. How order state transitions work
- Centralized in `backend/app/services/order_service.py`:
  - `OWNER_TRANSITIONS` allows `placed -> {accepted, cancelled}`, `accepted -> {preparing, cancelled}`, `preparing -> {ready, cancelled}`, `ready -> {cancelled}`, `assigned -> {cancelled}`.
  - `DELIVERY_TRANSITIONS` allows `assigned -> {out_for_delivery}`, `out_for_delivery -> {delivered}`.
  - `TERMINAL_STATES = {"delivered", "cancelled"}` blocks any modification once terminal.
  - `assign_delivery_partner()` (`owner.py`) strictly requires `order.status == "ready"` and verifies the target user has `role == "delivery"`.
  - `transition_order_status()` rejects invalid jumps with `HTTP 400`, automatically resolves open `AdminReminderLog` entries, and triggers `issue_simulated_refund_if_needed()` if cancelled.

### 9. How backend price calculation works
- In `create_order_transaction()` (`backend/app/services/order_service.py`), `OrderCreateRequest` only accepts `restaurant_id`, `delivery_address`, and `{menu_item_id, quantity}`. It never reads prices from the client. It loads every `MenuItem` from PostgreSQL, converts `menu_item.price` to `Decimal`, multiplies by `quantity`, and sums `subtotal` on the server.

### 10. Why historical price snapshots are required
- If a restaurant owner later updates a dish's price (`PATCH /menu-items/{id}`) or soft-deletes a dish (`DELETE /menu-items/{id}` setting `is_deleted=True`), past invoices and revenue statistics must not change retroactively. `order_items` stores immutable `item_name`, `unit_price`, and `line_total` columns copied at checkout time.

### 11. How database transactions work
- `create_order_transaction()` (`order_service.py`) validates restaurant/menu availability, inserts the `Order`, flushes to obtain `order.id`, inserts `OrderItem` snapshots, inserts a `PaymentLedger` payment row, and inserts an `AdminReminderLog` pending-order alert—all inside one SQLAlchemy session transaction. Any `HTTPException` or unexpected exception executes `db.rollback()` so zero partial records persist; only when all steps succeed does `db.commit()` run.

### 12. How simulated refunds work
- `issue_simulated_refund_if_needed()` (`order_service.py`) queries `PaymentLedger` for an existing successful `'refund'` entry for that `order_id`. If one already exists, it raises `HTTP 409 Conflict` to prevent duplicate refunds. Otherwise, if `order.payment_status == "paid"`, it inserts a new `'refund'` row (`REF-...`) in `payment_ledger` and sets `order.payment_status = "refunded"` in the same transaction. Both customer/owner cancellations and owner-approved post-delivery refund requests (`PATCH /orders/{id}/return`) use this function.

### 13. How Gemini receives customer-specific data securely
- Implemented in `generate_customer_ai_analysis()` and `_compute_order_metrics()` (`backend/app/services/ai_service.py`):
  - Queries strictly `Order.customer_id == customer_id` (latest 5 orders).
  - Computes all totals (`gross_order_value_inr`, `refunded_total_inr`, `net_spending_inr`, averages, status breakdown, top dishes) deterministically in Python `Decimal` before calling Gemini.
  - Strips all PII (no email, password, JWT, phone number, or delivery address is sent).
  - Wraps dish/restaurant text under `UNTRUSTED_ORDER_DATA_JSON` with system instructions treating those strings purely as data to defend against prompt injection.
  - Uses the official `google-genai` Python SDK (`genai.Client(api_key=...)`) solely on the backend and raises `HTTP 503` if Gemini fails or the key is missing (never fabricating AI output).

### 14. How AI rate limiting works
- `enforce_ai_rate_limit()` (`backend/app/core/rate_limiter.py`) queries `ai_request_logs` in PostgreSQL for rows matching `user_id` within the trailing 1-hour sliding window (`now - timedelta(hours=1)`). If `recent_count >= AI_REQUEST_PER_HOUR` (default `10`), it calculates the exact seconds until the oldest request expires and raises `HTTP 429 Too Many Requests` with a `Retry-After` header. Because it is stored in PostgreSQL, quotas persist across Render restarts and workers. (For anonymous guest calls on `/ai/recommend`, `enforce_guest_ai_rate_limit()` applies a per-IP in-memory sliding window.)

### 15. How frontend and backend communicate
- `src/lib/api.ts` centralizes all HTTP calls via `apiFetch()` using `VITE_API_BASE_URL` (pointing to Render in production or `http://localhost:8000` locally). It attaches `Authorization: Bearer <access_token>`, parses JSON/errors into `ApiError`, and on `401` uses a shared `refreshPromise` (`refreshAccessToken()`) so concurrent requests trigger only one `/auth/refresh` call and retry once without infinite loops.

### 16. How CORS works
- Because the frontend (`https://campus-bite-teal-theta.vercel.app`) and backend (`https://campus-bite-l1nk.onrender.com`) live on different origins, browsers send an `OPTIONS` preflight request before authenticated `POST`/`PATCH`/`DELETE` calls. FastAPI's `CORSMiddleware` (`backend/app/main.py`) validates the `Origin` against explicit `settings.cors_origin_list` (no wildcard `*` with credentials) and returns `Access-Control-Allow-Origin` and allowed methods/headers (`Authorization`, `Content-Type`, `Accept`).

### 17. How Render and Vercel deployment work
- **Vercel** builds the Vite React SPA (`npm run build` -> `dist/` via `vercel.json`) with `VITE_API_BASE_URL` baked into the client bundle and serves static assets globally over CDN with SPA rewrites.
- **Render** builds the Python FastAPI service inside `backend/` (`pip install -r requirements.txt` via `render.yaml`), runs `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, probes `/health` against Supabase PostgreSQL, and loads all secrets (`DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`) strictly from server environment variables.

### 18. How errors were identified and fixed
1. **Python 3.14 wheel conflict:** `psycopg2-binary==2.9.10` lacked Python 3.14 wheels; updated `requirements.txt` to `>=` bounds (`psycopg2-binary>=2.9.11`).
2. **Supabase DSN & Render paste errors:** `psycopg2` rejected `?pgbouncer=true`, unencoded `@` in passwords, and quoted Render env values; fixed `Settings.normalized_database_url` (`config.py`) to strip quotes/`pgbouncer` and safely URL-encode passwords.
3. **Gemini model deprecation:** Live probing caught `gemini-2.5-flash` returning `404 NOT_FOUND`; verified available models via `client.models.list()` and updated to `gemini-3.5-flash`.
4. **Frontend-backend schema & persistence gaps:** Enriched `OrderResponse`, `RestaurantResponse`, `ReviewResponse`, and `AIOrderAnalysisResponse`, added `localStorage` cart/session persistence + live pre-checkout availability checks, and optimized `GET /owner/stats` to SQL aggregates.
5. **Render-Vercel CORS:** Verified live `OPTIONS` preflight returned `400` before adding `https://campus-bite-teal-theta.vercel.app` to Render `CORS_ORIGINS`, then re-verified `200 OK`.

### 19. What limitations remain
- Frontend uses React + Vite + TypeScript rather than 8 separate static HTML/CSS/JS pages.
- Classroom MVP stores JWTs in `localStorage` instead of `HttpOnly` cookies.
- Payments are simulated in `payment_ledger` rather than using a real payment gateway.
- Render free-tier instances experience cold-start spin-up (~30–50s) after inactivity.
- Live Chrome DevTools automated screenshot capture was blocked locally (`DevToolsActivePort ENOENT`).
