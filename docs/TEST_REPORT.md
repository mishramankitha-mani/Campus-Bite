# Campus Byte — Stage 4 Quality Assurance & Security Test Report

**Date:** 2026-12-12  
**Test Environment:**
- **Backend Automated Tests:** Isolated SQLite test DB (`test_campus_byte.db` created/dropped per module run — Supabase untouched), Python 3.14.7, Pytest 9.2.0, FastAPI `TestClient`
- **Live Integration Verified (Stage 3):** FastAPI Uvicorn (`127.0.0.1:8000`) + Live Supabase PostgreSQL 17.12 + Google Gemini `gemini-3.5-flash`
- **Frontend Build & Type Safety:** TypeScript 7 (`tsc --noEmit`), Vite 8.4.2 (`vite build`)

---

## 1. Detailed Test Execution Log

| Test ID | Feature | Preconditions | Test Steps | Expected Result | Actual Result | Status | Evidence | Corrective Action |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | System Root, Health & Swagger | Isolated test DB initialized | Call `GET /`, `GET /health`, `GET /docs` | All return `200`, health reports `database: connected` | Returned `200`, `database: connected`, Swagger UI HTML | **Passed** | `test_01_root_and_health` | None |
| **TC-02** | Customer Registration & Privilege Escalation Guard | Unauthenticated client | `POST /auth/register` with `"role": "owner"` in body; repeat same email | First returns `201` with `role="customer"`; duplicate returns `409` | Returned `201` (`role="customer"`), duplicate `409` | **Passed** | `test_02_registration_privilege_escalation_ignored_and_duplicate_email` | None |
| **TC-03** | Login Invalid Credentials | Seeded users exist | `POST /auth/login` with wrong password and unknown email | Both return `401 Unauthorized` | Both returned `401` | **Passed** | `test_03_login_invalid_password_and_unknown_email` | None |
| **TC-04** | JWT Verification (Missing, Tampered, Expired, Wrong Type) | Valid user tokens | Call `/auth/me` with missing token, tampered signature, expired JWT, refresh token; call `/auth/refresh` with access token | All 5 cases return `401 Unauthorized` | All 5 returned `401` | **Passed** | `test_04_jwt_unauthorized_expired_tampered_and_wrong_type` | None |
| **TC-05** | Refresh Token Rotation & Logout Revocation | Registered user | Call `/auth/refresh`, reuse old refresh token, call `/auth/logout`, reuse rotated token | Rotation `200`; old token `401`; logout `200`; revoked token `401` | Exact match | **Passed** | `test_05_refresh_rotation_and_logout_revocation` | None |
| **TC-06** | RBAC & Cross-User IDOR Isolation | 2 customers, 2 owners, 2 delivery partners | Cross-role calls (`/owner/*`, `/delivery/*`, `/orders/my`, `/menu-items`); Owner2 mutating Owner1 restaurant/menu/order; Cust2/Deliv2 reading/mutating Cust1/Deliv1 order | All unauthorized/cross-tenant calls return `403 Forbidden` | All 13 cross-role/IDOR checks returned `403` | **Passed** | `test_06_rbac_and_cross_user_idor_isolation` | None |
| **TC-07** | Checkout Validation, Price Tampering & Rollback | Customer logged in | Send empty cart (`422`), qty 0/51 (`422`), mixed restaurant (`400` + DB count unchanged), unavailable item (`400`), client-tampered `subtotal: 1.00` (`201` with DB price) | Invalid carts rejected atomically with rollback; DB prices enforced | Exact match; zero orphan `Order` or `PaymentLedger` rows on rollback | **Passed** | `test_07_checkout_validation_price_tampering_and_rollback` | None |
| **TC-08** | Order Lifecycle State Machine & Cancellations | Orders in `placed`, `accepted`, `out_for_delivery`, `cancelled` | Customer cancel `placed` -> refund (`200`), cancel twice (`400`), skip `placed -> ready` (`400`), assign non-ready (`400`), owner cancel `accepted` -> refund (`200`), owner mark `out_for_delivery` (`400`), owner cancel `out_for_delivery` (`400`), premature review/refund (`400`) | All valid transitions succeed; all invalid transitions rejected `400` | Exact match | **Passed** | `test_08_order_lifecycle_invalid_transitions_and_cancellations` | None |
| **TC-09** | Historical Snapshots & `image_url` XSS Guard | Owner + Customer | Submit `javascript:alert(1)` `image_url` (`422`); create dish at ₹100, order qty 2 (`subtotal=200`), update dish price to ₹250 & soft-delete; inspect public menu & past order | Unsafe URL rejected `422`; soft-deleted item hidden; past order retains `"Snapshot Special"` @ `100.00` | Exact match | **Passed** | `test_09_historical_price_snapshot_and_menu_crud_xss_guard` | Hardened `schemas.py` `_validate_safe_image_url` |
| **TC-10** | Reviews, Refund Rejection/Approval & Duplicate Guard | Delivered orders | Invalid rating 6 (`422`), valid review (`201`), duplicate review (`409`); duplicate refund request (`409`), owner reject (`200`, `payment_status=paid`, 1 ledger row); owner approve (`200`, `payment_status=refunded`, 2 ledger rows), double approve (`400`) | All rules enforced | Exact match | **Passed** | `test_10_reviews_and_refund_approval_rejection_and_duplicate_prevention` | None |
| **TC-11** | AI Auth, Empty History, Failure 503 & Per-User 429 | Mocked Gemini client (`unittest.mock`) + isolated DB | Unauthenticated (`401`), owner (`403`), 0-order customer (`200`, `orders_analyzed=0`), provider exception (`503`), Cust1 hits 10/hr -> 11th returns `429` + `Retry-After`, Cust2 still `200` | Auth, failure handling, isolation, and independent 429 quotas verified | Exact match | **Passed** | `test_11_ai_auth_isolation_failure_handling_and_rate_limits` | None |
| **TC-12** | AI Recommender Veg Filter & Guest Rate Limit | Mocked Gemini client | Verify `_is_non_veg_dish` excludes chicken burgers/momos; send 10 `/ai/recommend` requests -> 11th returns `429` + `Retry-After` | Non-veg dishes filtered out across all restaurants; 11th returns `429` | Exact match | **Passed** | `test_12_ai_recommend_veg_filter_and_rate_limit` | Hardened in Stage 2 |
| **TC-13** | SQL Injection & Input Validation Safety | Seeded test DB | Send `' OR '1'='1'; DROP TABLE users;--` to `/restaurants?search=` and SQLi string to `/auth/login` | Parameterized SQL returns 0 matches safely; `users` table intact; login rejects `422`/`401` | Exact match | **Passed** | `test_13_sql_injection_and_input_validation_safety` | None |
| **TC-14** | Render `DATABASE_URL` Normalization | Invalid quote/prefix/pgbouncer URI variants | Normalize quoted, `DATABASE_URL=`, `psql `, and `?pgbouncer=true` Supabase strings via `Settings.normalized_database_url` | All parse cleanly as `postgresql+psycopg2` with `sslmode=require` and no `pgbouncer` | Exact match | **Passed** | `test_14_database_url_normalization_handles_render_paste_formats` | Fixed in `backend/app/core/config.py` |
| **TC-15** | Live Supabase + Gemini E2E & Rate Limit (Stage 3) | Live `backend/.env` | Full 7-step E2E lifecycle + live `gemini-3.5-flash` + 11th `429` against Supabase PostgreSQL 17.12 | All E2E steps `200`/`201`/`400` as expected; 11th AI `429` | Passed (`e2e_stage3_supabase.py`) | **Passed** | Stage 3 log (`task-311`) | None |
| **TC-16** | Live Vercel + Render Production Smoke Tests | Deployed Vercel + Render + CORS | Verify Vercel HTML/JS, Render `/health` & `/docs`, CORS preflight, all 3 logins, registration, order lifecycle, review, refund, ledger, Gemini AI | All 6 production smoke checks passed (`200`/`201`) | Passed (`prod_smoke_test.py` & `final_audit_verify.py`) | **Passed** | Stage 5 log (`task-466`) | None |
| **TC-17** | Frontend TypeScript & Vite Production Build | `npm install` complete | Run `tsc --noEmit` and `vite build` | `0` TS errors; bundle builds cleanly | `0` errors; `dist/` built cleanly | **Passed** | `task-383` output | None |
| **TC-18** | Live Chrome Browser UI & Responsive Checks (375–1440px) | Chrome remote debugging | Open app in Chrome across 375px, 768px, 1024px, 1440px; verify forms, buttons, console, overflow | Zero console errors or layout overflow | Chrome DevTools failed to connect (`DevToolsActivePort ENOENT`) | **Blocked** | Browser subagent error | Enable `chrome://inspect/#remote-debugging` for manual/automated visual check |

---

## 2. Summary Metrics

- **Total Test Cases Tracked:** 18 (14 automated pytest suites + 1 local Supabase/Gemini E2E + 1 live Vercel/Render production smoke suite + 1 frontend lint/build + 1 Chrome browser UI/responsive suite)
- **Passed:** **17** (`14/14` `pytest` in `35.37s` + live Supabase/Gemini E2E + live Vercel/Render smoke tests + `tsc --noEmit` & `vite build`)
- **Failed:** **0**
- **Blocked:** **1** (Live Chrome DevTools browser & responsive layout inspection — `DevToolsActivePort ENOENT`)
- **Not Executed:** **0** (all planned automated backend/security/build/production smoke checks were executed)

---

## 3. Security & Performance Assessment Summary

### Security Controls Verified
1. **Password Storage:** Bcrypt (12 rounds) verified (`backend/app/core/security.py`); zero plaintext passwords stored.
2. **Secret Hygiene:** `.gitignore` excludes `.env*` (except examples), `backend/.env` and `.env` are untracked, and `backend/app/main.py` refuses PostgreSQL startup if `JWT_SECRET` uses the default `"change-me..."` placeholder.
3. **XSS & Injection:** Zero `dangerouslySetInnerHTML`/`innerHTML`/`eval` in `src/`; Pydantic `_validate_safe_image_url` blocks `javascript:`/`data:` URIs; SQLAlchemy parameterized queries resist SQL injection (`TC-13`).
4. **Access Control & Business Integrity:** Strict RBAC + ownership checks on all order, menu, restaurant, review, refund, and payment endpoints (`TC-06`), DB-authoritative pricing (`TC-07`), centralized state machine (`TC-08`), duplicate refund/review prevention (`TC-10`), and PII-stripped Gemini prompts with DB-backed 10/hr rate limiting (`TC-11`, `TC-12`).

### Performance Optimizations Verified
- Eliminated N+1 queries on `Order` serialization via `order_query_options()` (`joinedload` for `items`, `restaurant`, `customer`, `delivery_partner`, `review`).
- Batched aggregate queries in `restaurants.py` (`_enrich_restaurants`) and SQL `COUNT`/`SUM`/`CASE` aggregates in `owner.py` (`get_owner_stats`).
- Lazy-loaded homepage dish search in `StorefrontView.tsx` and eliminated duplicate `/restaurants` requests on initial mount.

### Remaining Defects / Blockers
- **Critical Defects:** **0** remaining in backend API, database schema, authentication, checkout, AI, or TypeScript build.
- **Verification Gap:** Live interactive Chrome rendering & responsive checks (`375px`, `768px`, `1024px`, `1440px`) remain **Blocked** until Chrome remote debugging is enabled (`chrome://inspect/#remote-debugging`).

---

## 4. Manual Browser Testing & Screenshot Reconciliation (Final Closure)

- **Distinction Between Automated and Manual Verification:** Chrome DevTools automation (`TC-18`) remains **Blocked** (`DevToolsActivePort ENOENT`), and explicit pass/fail sign-off for each manual browser scenario was not submitted by the student. Therefore, the 10 UI requirement tests in `docs/REQUIREMENT_MATRIX.md` remain **Blocked** (never marked passed without direct verification).
- **Verified Visual Screenshot Evidence (`screenshots/`, 16 PNGs, zero leaked secrets):**
  - **Covered (7 of 12 categories):** Homepage (`223642`, `223656`), Login (`224242`), Restaurant Menu (`224311`), Shopping Cart & Order Confirmation (`224337`, `224351`), Customer Dashboard & Refund Flow (`224426`, `224720`, `224758`, `224813`), Restaurant Owner Dashboard (`224512`, `224528`, `224544`, `224606`), and Delivery Partner Dashboard (`224635`, `224648`).
  - **Uncaptured (5 of 12 categories):** AI Order Summary output, AI Personalized Insights output, Swagger UI (`/docs`), Supabase Database tables, and Mobile Responsive (`375px`) view.
