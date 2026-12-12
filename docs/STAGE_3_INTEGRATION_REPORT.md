# Campus Byte — Stage 3 Full-Stack Integration & Gemini AI Report

**Date:** 2026-12-12  
**Frontend:** React 19 + TypeScript + Vite 8 (`http://localhost:5173`)  
**Backend:** Python FastAPI + SQLAlchemy (`http://localhost:8000`)  
**Database:** Live Supabase PostgreSQL 17.12  
**AI Provider:** Google Gemini (`google-genai` SDK, `gemini-3.5-flash`)

---

## 1. Frontend-to-FastAPI Integration Changes

1. **Removed Express Mock from Dev/Start Scripts ([package.json](file:///c:/Users/PC/Desktop/project/campus-byte%20AI/package.json)):**
   - Updated `"dev"` to `"vite --port 5173"` and `"start"` to `"vite preview --port 4173"`, disconnecting `server.ts` from normal development and production builds.
2. **Centralized FastAPI Client ([src/lib/api.ts](file:///c:/Users/PC/Desktop/project/campus-byte%20AI/src/lib/api.ts)):**
   - Configured `API_BASE_URL` via `VITE_API_BASE_URL` (defaulting to `http://localhost:8000` locally, never `/api` mock).
   - Created root [.env.example](file:///c:/Users/PC/Desktop/project/campus-byte%20AI/.env.example) (`VITE_API_BASE_URL="http://localhost:8000"`) and local gitignored `.env`.
   - Centralized JWT Bearer header injection, `getToken()`, `getRefreshToken()`, `saveSession()`, `clearSession()`, `getCurrentUser()`, `fetchData()`, and single-flight `refreshAccessToken()` (uses shared `refreshPromise` to prevent duplicate concurrent refreshes, `allowRetry` flag to prevent infinite loops, and clears session if refresh fails).
   - *Classroom MVP Security Note:* Auth tokens and cart state are persisted in `localStorage` (`campus_byte_session_v1`, `campus_byte_cart_v1`) for refresh continuity; production deployments with stricter XSS requirements should migrate to `HttpOnly` Secure cookies.
3. **Removed Hardcoded Fallbacks & Mock Strings:**
   - Scanned `src/` for `setTimeout`/`setInterval`/mock data: zero fake timers found.
   - Removed hardcoded `4.7` default rating and `8 dishes` fallback in `StorefrontView.tsx` (now renders `"New"` / `"No ratings yet"` when `review_count == 0`, and real DB `dish_count`).
   - Removed hardcoded 3-restaurant string in `OperationsDashboard.tsx` delivery header.

---

## 2. Investigation of the 5 Known Lecture Integration Issues

| # | Known Lecture Issue | Root Cause Found | Fix Implemented & Retest Result |
| :--- | :--- | :--- | :--- |
| **1** | **Unavailable items incorrectly displayed in cart** | Persisted `localStorage` cart could hold dishes later marked Sold Out or archived (`is_deleted=True`). | `StorefrontView.tsx` fetches live restaurant & menu state whenever the Cart Drawer opens, flags unavailable/closed items, offers 1-click removal, and blocks checkout (`400` also enforced server-side in `order_service.py`). |
| **2** | **Customer dashboard filters not functioning** | `CustomerDashboard.tsx` requested `/orders/my?status=...` without explicit `limit`, capping at FastAPI default `10`. | Updated `CustomerDashboard.tsx` to send `URLSearchParams({ limit: '50', status })`; verified live `GET /orders/my?status=placed&limit=50` and `status=delivered` against Supabase (`200 OK`). |
| **3** | **Address update API not functioning** | Needed verification against FastAPI `PATCH /orders/{id}/address` and state guard. | Verified `PATCH /orders/4/address` returns `200 OK` while `placed`, persists to Supabase, and rejects with `400 Bad Request` once `accepted`. |
| **4** | **Cancel order API not responding** | Needed verification of `POST /orders/{id}/cancel`, simulated refund, and reminder resolution. | Verified `POST /orders/4/cancel` returns `200 OK` while `placed` (sets `status=cancelled`, `payment_status=refunded`, logs refund in `payment_ledger`), and rejects with `400` once `accepted`. |
| **5** | **Dashboard loading delays** | `StorefrontView.tsx` duplicated `/restaurants` fetch and eagerly fetched all 8 restaurant menus (`8 x 50` rows) on mount; `GET /owner/stats` loaded all ORM `Order` & `PaymentLedger` rows into Python. | Eliminated duplicate `/restaurants` call and switched full-menu dish search to lazy loading on query; refactored `get_owner_stats` (`backend/app/api/routes/owner.py`) to SQL `func.count`/`case`/`func.sum` aggregates. |

---

## 3. End-to-End Integration, Gemini AI & Rate Limit Evidence

Executed `e2e_stage3_supabase.py` against **live FastAPI (`127.0.0.1:8000`) + Supabase PostgreSQL 17.12 + Gemini `gemini-3.5-flash`**:

1. **CORS Preflight (`OPTIONS /orders`, `Origin: http://localhost:5173`):** `200 OK` (`access-control-allow-origin: http://localhost:5173`).
2. **Registration & Token Rotation:** `POST /auth/register` (`e2e_1797082965@campus.demo`) -> `201 Created` (`role: customer`); `POST /auth/refresh` -> `200 OK`.
3. **Catalog Browsing:** `GET /restaurants?limit=20` (`8` restaurants), `GET /restaurants/1/menu?limit=50` (`Mysore Masala Dosa`, ₹135.00).
4. **Order 1 (Address Update & Customer Cancel):** `POST /orders` -> `201` (Order #4) -> `PATCH /orders/4/address` -> `200` -> `POST /orders/4/cancel` -> `200` (`payment_status: refunded`, 2 ledger entries).
5. **Order 2 (Full Lifecycle + Review + Refund):**
   - `POST /orders` -> `201` (Order #5) -> `GET /orders/my?status=placed&limit=50` -> `200`.
   - Owner (`owner@campus.demo`) transitions `accepted` -> `preparing` -> `ready` -> `POST /orders/5/assign` (`assigned`) -> `200`.
   - Late customer address edit & cancel blocked (`400 Bad Request`).
   - Delivery partner (`delivery@campus.demo`) sees Order #5 -> transitions `out_for_delivery` -> `delivered` -> `200`.
   - Customer reviews Order #5 (`POST /orders/5/review` -> `201`), requests refund (`POST /orders/5/return` -> `200`), owner approves (`PATCH /orders/5/return` -> `200`, `payment_status: refunded`), `GET /orders/5/payments` shows 2 ledger rows (`payment`, `refund`).
   - `GET /owner/stats` reflects live PostgreSQL totals (`total_orders: 5`, `gross_revenue: 1415.00`, `refunded_amount: 405.00`, `net_revenue: 1010.00`).
6. **Gemini AI (`POST /ai/orders`):**
   - `summary` -> `200 OK` (`orders_analyzed: 2`, `remaining_quota: 9`, Python-computed INR gross vs. net, PII stripped).
   - `insights` -> `200 OK` (`orders_analyzed: 2`, `remaining_quota: 8`).
7. **Server-Side Rate Limit (`AI_REQUEST_PER_HOUR=10`):**
   - Requests 3–10 -> `200 OK`.
   - **11th request** -> **`429 Too Many Requests`** (`Retry-After: 3485` header).
8. **Frontend Build & Dev Server:** `tsc --noEmit` (`0` errors), `vite build` (`950ms`, bundle contains `localhost:8000`), `vite --port 5173` serves `200 OK`. `pytest` (`4 passed in 4.54s`).

*Note:* Interactive UI clicks inside Chrome remain unexecuted due to `DevToolsActivePort ENOENT` (Chrome remote debugging not enabled on host).
