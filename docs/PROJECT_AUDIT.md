# Campus Byte — Stage 0 Project Audit Report

**Audit Date:** 2026-12-12  
**Workspace:** `c:\Users\PC\Desktop\project\campus-byte AI`  
**Author:** Mani Mishra

---

## 1. Executive Summary

Google AI Studio generated a **hybrid workspace** containing:
1. A **React 19 + TypeScript + Vite 8 + Tailwind CSS v4** frontend (`src/`).
2. A **2,466-line Node.js + Express in-memory simulation server** (`server.ts`) intended only for AI Studio's browser preview container (`npm run dev` -> `tsx server.ts` on port 3000).
3. A **modular Python FastAPI + SQLAlchemy + PostgreSQL/Supabase + `google-genai` backend** inside `backend/`.

**Crucial Finding:** While `backend/` already implements a strong, modular FastAPI architecture with 10 SQLAlchemy tables, Bcrypt, HS256 JWT access/refresh rotation, transactional checkout, centralized order state machine, and Gemini integration, **the frontend (`src/`) is NOT wired to `backend/`**—it is currently wired to `/api/*` targeting the in-memory `server.ts` mock! Furthermore, neither `node_modules` nor `backend/.venv` is installed yet, `.env` files do not exist, Git is not initialized, and no tests have been executed.

---

## 2. Existing Architecture & Technology Stack Comparison

| Layer | Lecture Requirement | Existing Implementation | Compliance Assessment | Migration / Action Needed |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JS ES6+, JS modules, Fetch/Axios, Responsive design, Browser storage, 8 separate `.html` pages (`frontend/`) | React 19 + TypeScript + Vite 8 + Tailwind CSS v4 SPA (`index.html` + `src/`) | **Differs from strict Vanilla JS / 8-page template**, though uses HTML5, CSS3, ES6+, Fetch API, responsive Tailwind grid | **Requires user approval:** Keep polished React/Vite SPA wired to FastAPI (Option A, recommended for urgent deadline) OR rewrite into 8 static Vanilla HTML/JS files (Option B, ~6–10 hrs) |
| **Preview / Mock Server** | None (must use FastAPI backend) | `server.ts` (Express, in-memory arrays, `scrypt` hashing, `@google/genai`) | **Violates backend & DB requirements if used in production** | Disconnect from production workflow; configure Vite/frontend to call FastAPI directly |
| **Backend** | Python, FastAPI, Uvicorn, SQLAlchemy ORM, Pydantic, JWT (HS256, 30m/7d), Bcrypt, `.env` config | Python FastAPI, Uvicorn, SQLAlchemy 2.0, Pydantic v2, PyJWT, Bcrypt (`backend/`) | **Compliant** | Verify Python 3.14 package installation, enrich response schemas, harden `/ai/recommend`, update CORS |
| **Database** | PostgreSQL on Supabase (SQLite for temporary local tests only) | SQLAlchemy models for 8 core tables + `refresh_tokens` + `ai_request_logs`; default fallback `sqlite:///./campus_byte.db` | **Compliant structure; Supabase not yet connected** | Obtain Supabase `DATABASE_URL` privately in `backend/.env` and verify live PostgreSQL connectivity |
| **AI** | Google Gemini API, `google-genai` Python SDK, server-side, prompt engineering, summary & insights, 10/hr per-user rate limit | `google-genai==1.5.0`, `POST /ai/orders` (`summary` & `insights`), DB-backed `ai_request_logs` limiter, plus `POST /ai/recommend` | **Mostly compliant** | Add `remaining_quota` & `metrics` to `/ai/orders` response; add rate limit & fix `veg` filter on `/ai/recommend`; verify live Gemini call |
| **Deployment** | Git & GitHub (`Campus-Byte`), Render (backend), Vercel (frontend), Supabase (PostgreSQL), Swagger `/docs` | `.gitignore`, `.env.example`, `backend/.env.example`, `README.md` exist; no Git repo or live deployments yet | **Not yet deployed** | Initialize Git, verify builds, deploy backend to Render & frontend to Vercel after user approval |

---

## 3. Current Folder Structure

```text
campus-byte AI/
├── .aistudio/                  # AI Studio internal metadata/artifacts
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── dependencies.py # Bearer JWT + RBAC guards
│   │   │   └── routes/         # auth, restaurants, menu, orders, owner, delivery, reviews_refunds, ai
│   │   ├── core/               # config.py, security.py, rate_limiter.py
│   │   ├── db/                 # session.py, seed.py
│   │   ├── models/models.py    # 10 SQLAlchemy tables
│   │   ├── schemas/schemas.py  # Pydantic v2 schemas
│   │   ├── services/           # order_service.py, ai_service.py
│   │   ├── utils/pagination.py # {items, page, limit, total}
│   │   └── main.py             # FastAPI entry point, CORS, /health, /docs
│   ├── tests/test_api.py       # 4 pytest integration tests
│   ├── .env.example
│   └── requirements.txt
├── public/assets/aistudio/     # AI Studio paste artifact (34 KB)
├── src/
│   ├── assets/images/          # 10 campus restaurant & dish JPG images
│   ├── components/             # AuthModal, StorefrontView, AIConciergeView, CustomerDashboard, OperationsDashboard
│   ├── lib/api.ts              # Fetch wrapper (currently targets /api/* with in-memory session)
│   ├── types/campus.ts
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── .env.example
├── .gitignore
├── index.html
├── metadata.json
├── package.json                # scripts.dev = "tsx server.ts"
├── README.md
├── server.ts                   # 2,466-line Express in-memory preview server
├── tsconfig.json
└── vite.config.ts
```

---

## 4. Detailed Findings

### 4.1 Implemented Code Observed (Not Yet Runtime-Verified)
- **Backend (`backend/`):**
  - 8 required core tables (`users`, `restaurants`, `menu_items`, `orders`, `order_items`, `reviews`, `payment_ledger`, `admin_reminder_log`) + `refresh_tokens` + `ai_request_logs`.
  - Bcrypt (12 rounds), HS256 JWT access (30m) & refresh (7d) with SHA-256 token hashing and rotation.
  - Public registration strictly creates `customer` role.
  - Transactional checkout (`create_order_transaction`) recalculating prices strictly from DB `MenuItem.price` using `Decimal`.
  - Centralized order state machine (`OWNER_TRANSITIONS`, `DELIVERY_TRANSITIONS`, `TERMINAL_STATES`).
  - Simulated refund ledger with duplicate-refund check (`HTTP 409`).
  - Server-side `google-genai` SDK integration (`POST /ai/orders`) with Python-computed gross vs. net INR metrics, PII stripping, prompt injection defense (`UNTRUSTED_ORDER_DATA_JSON`), and DB-backed 10/hr per-user rate limit.
  - Idempotent seed script with 3 demo accounts and 8 realistic Indian campus restaurants with INR pricing.
- **Frontend (`src/`):**
  - Clean responsive UI covering storefront, menu view, cart drawer, AI food concierge, customer order history + AI analyst, restaurant owner console, and delivery partner console.

### 4.2 Broken / Mismatched / Incomplete Features (with File-Level Evidence)
1. **Frontend-Backend Disconnection (P0):**
   - `package.json:7-8` sets `"dev": "tsx server.ts"` and `"start": "node server.ts"`.
   - `server.ts:227-235` stores `users`, `restaurants`, `menuItems`, `orders`, `reviews`, `paymentLedger`, `adminReminders`, `refreshTokens`, `aiRequestLogs` strictly in RAM arrays (wiped on restart) and hashes passwords with `crypto.scryptSync` (`server.ts:28-42`) instead of `bcrypt`.
   - `src/lib/api.ts:76` hardcodes `/api${endpoint}` (`fetch('/api/auth/login')`, etc.) targeting `server.ts`, with **no** `VITE_API_BASE_URL` env config. Meanwhile `backend/app/main.py:104-111` mounts all routers at root (`/auth/login`, `/restaurants`, `/orders`, etc.) without `/api`.
2. **Response Schema Mismatches (`src/types/campus.ts` vs `backend/app/schemas/schemas.py`) (P1):**
   - `OrderResponse` (`backend/app/schemas/schemas.py:159-174`) omits `restaurant_name`, `restaurant_address`, `customer_name`, `delivery_partner_name`, and `has_review`, which `CustomerDashboard.tsx:339, 395, 530` and `OperationsDashboard.tsx:564, 566, 581, 626, 629, 788, 790` expect (unlike `server.ts` which enriches orders via `enrichOrder`). Without `has_review`, the "Write Review" button remains visible after reviewing.
   - `OrderItemResponse` (`backend/app/schemas/schemas.py:148-156`) omits `order_id` (`src/types/campus.ts:58`).
   - `RestaurantResponse` (`backend/app/schemas/schemas.py:69-80`) omits `average_rating`, `review_count`, and `dish_count` (`StorefrontView.tsx:334-336, 641` fall back to hardcoded `4.7` and `8 dishes`).
   - `ReviewResponse` (`backend/app/schemas/schemas.py:183-192`) omits `customer_name` (`StorefrontView.tsx:658` falls back to `'Student'`).
   - `AIOrderAnalysisResponse` (`backend/app/schemas/schemas.py:245-248`) omits `remaining_quota` and `metrics` (`CustomerDashboard.tsx:618-639` won't display Gross vs. Net summary cards or remaining hourly quota).
3. **Missing Frontend Persistence & Helper Functions (P1):**
   - `src/App.tsx:31` keeps `cart` only in React `useState<CartEntry[]>([])` — lost on page refresh.
   - `src/lib/api.ts:4-28` stores `memorySession` only in JS memory (`let memorySession: AuthSession | null = null`) — refreshing the browser logs out the user. `getRefreshToken()` and `getCurrentUser()` helpers are also missing.
4. **Missing Owner UI Controls (P1):**
   - `src/components/OperationsDashboard.tsx:957-993` supports adding dishes, toggling availability, and soft-deleting dishes, but has **no Edit Menu Item UI** (even though `PATCH /menu-items/{id}` exists in `backend/app/api/routes/menu.py:71-83`).
   - `src/components/OperationsDashboard.tsx:941-954` only toggles `is_open` — no UI to edit restaurant name, description, address, or contact number (`PATCH /restaurants/{id}` exists in `backend/app/api/routes/restaurants.py:54-79`).
   - `src/components/OperationsDashboard.tsx:770-918` has no status filter on the Owner Order Queue.
5. **AI Concierge Security & Filter Bugs in FastAPI (P1):**
   - `backend/app/api/routes/ai.py:43-58` (`POST /ai/recommend`) does **not** call `enforce_ai_rate_limit` or require authentication, leaving Gemini quota exposed to unlimited calls.
   - `backend/app/services/ai_service.py:240-243` filters `dietary == "veg"` only by `open_map[d.restaurant_id].name != "Non Veg Point"`, failing to exclude chicken dishes in `Burger Point` (`seed.py:130, 132`) and `Noodle & Momos Point` (`seed.py:171`).
6. **CORS Mismatch (P0):** `backend/app/core/config.py:24` and `backend/.env.example:6` default `CORS_ORIGINS` only to `http://localhost:5500,http://127.0.0.1:5500`, missing Vite's `http://localhost:5173`.
7. **Runtime & Python 3.14 Verification Pending (P0):** Local system runs **Python 3.14.7** and **Node v24.19.0**. Neither `backend/.venv` nor `node_modules` is installed yet; wheel compatibility of `psycopg2-binary==2.9.10`, `pydantic==2.10.4`, and `bcrypt==4.2.1` on Python 3.14 must be verified. Automated coverage in `backend/tests/test_api.py` currently has only 4 tests.

### 4.3 Security Assessment (Static)
- **No exposed secrets** found in tracked source files or `.env.example` templates (`backend/.env.example`, `.env.example`).
- **`.gitignore` properly excludes** `.env*` (except examples), `.venv/`, `backend/.venv/`, `node_modules/`, `*.db`, `*.sqlite3`, `dist/`.
- **Security Risks Found:**
  1. **Unauthenticated & Un-rate-limited AI Endpoint:** `backend/app/api/routes/ai.py:43-58` (`POST /ai/recommend`) has no rate limiting.
  2. **Insecure Default Fallback Secret:** `backend/app/core/config.py:18` defaults `JWT_SECRET` to `"change-me-in-production-use-32-byte-secret"` without a production startup guard.
  3. **In-Memory Mock Backend (`server.ts`):** Uses `scrypt` and RAM-only storage (`server.ts:28-42, 227-235`); must not be used in production.
  4. **Positive Controls Verified in Code:** `backend/app/api/dependencies.py:40` reloads the `User` row from DB on every request; `backend/app/api/routes/auth.py:55-75` forces `role="customer"` on public registration; `backend/app/services/order_service.py:109-111` computes `subtotal` strictly from DB `MenuItem.price`; `backend/app/services/ai_service.py:135-163` strips PII (no emails, phones, addresses, passwords, or tokens) and isolates untrusted order strings.

---

## 5. Readiness Summary & Coverage Metrics

*(Calculated strictly from the 26 audited requirements in `docs/REQUIREMENT_MATRIX.md`)*

- **Total Audited Requirements:** 26
- **Implemented:** 13 / 26 (**50.0%**)
- **Partially Implemented:** 10 / 26 (**38.5%**)
- **Incorrect:** 2 / 26 (**7.7%** — Express `server.ts` active as `dev`/`start`, frontend `/api` targeting mock)
- **Missing:** 1 / 26 (**3.8%** — Git/GitHub, Render, Vercel, final docs/screenshots)
- **Test Pass Rate:** **0 / 26 executed (0.0% tested)** — no runtime or automated tests have been run yet.

**Database Readiness:** Models & seed code ready; live Supabase PostgreSQL connection not yet configured or probed.  
**AI Readiness:** SDK code written in `backend/app/services/ai_service.py`; needs `/ai/recommend` rate limit & veg filter fix, plus live `GEMINI_API_KEY` verification.  
**Deployment Readiness:** Blocked until frontend-to-FastAPI integration, Supabase connection, automated pytest + browser QA, and Git initialization are completed.

---

## 6. Recommended Implementation Sequence & Effort

1. **Decision Gate (5 min):** Confirm **Option A** (preserve React/Vite frontend wired to FastAPI) vs **Option B** (rewrite to 8 Vanilla HTML/CSS/JS pages).
2. **Stage 2 — Backend & Database Verification (~1.5 hrs):** Set up Python `.venv`, verify `requirements.txt` on Python 3.14, configure `backend/.env` with Supabase `DATABASE_URL` & `JWT_SECRET`, enrich response schemas, harden `/ai/recommend`, run & expand `pytest` suite, generate `docs/DATABASE_SCHEMA.md` & `docs/API_CONTRACT.md`.
3. **Stage 1 & 3 — Frontend Completion & FastAPI Integration (~1.5 hrs):** Update `src/lib/api.ts` (`VITE_API_BASE_URL`, `localStorage` session & cart persistence, `getRefreshToken`, `getCurrentUser`), add Owner Edit Menu Item / Restaurant Info / Order Filter UI, run Vite dev server against FastAPI, verify E2E workflow + Gemini AI + 429 rate limiting + responsive viewports (375px–1440px).
4. **Stage 4 — Full QA & Security Testing (~1 hr):** Run expanded pytest suite, browser automation tests, security checklist, produce `docs/TEST_REPORT.md` & screenshots.
5. **Stage 5 & 6 — Deployment & Final Submission (~1 hr):** Initialize Git & push to GitHub (with approval), deploy backend to Render, deploy frontend to Vercel, configure production CORS, run live smoke tests, finalize `README.md`, `docs/DEMO_VIDEO_SCRIPT.md`, `docs/INTERVIEW_PREPARATION.md`, `docs/FINAL_SUBMISSION.md`.
