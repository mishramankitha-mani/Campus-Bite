# Campus Byte — AI-Powered Campus Restaurant Ordering & Delivery Management System

**Author:** Mani Mishra  
**Live Frontend (Vercel):** https://campus-bite-teal-theta.vercel.app  
**Live Backend API (Render):** https://campus-bite-l1nk.onrender.com  
**Interactive API Docs (Swagger UI):** https://campus-bite-l1nk.onrender.com/docs  
**GitHub Repository:** https://github.com/mishramankitha-mani/Campus-Bite  
**Demo Video:** `[PENDING_UPLOAD_URL — local video screenshots/Campus Bite .mp4 (277 MB) excluded via .gitignore; script at docs/DEMO_VIDEO_SCRIPT.md]`

---

## 1. Project Overview

**Campus Byte** is a full-stack, role-based restaurant ordering, delivery management, and culinary analytics platform built for college campuses. It connects **Customers (Students)**, **Restaurant Owners**, and **Delivery Partners** across 8 campus food outlets with real-time order lifecycle tracking, transactional simulated payments/refunds, operational reminders, and **Google Gemini AI** order insights.

## 2. Business Objective

Campus students face fragmented food ordering across hostel canteens and campus outlets, unclear kitchen prep status, manual delivery coordination, and zero spending visibility. Campus Byte solves this with:
- Centralized multi-restaurant browsing and single-restaurant cart checkout with authoritative backend pricing.
- Role-isolated kitchen queue, delivery assignment, and last-mile hostel drop-off tracking.
- Auditable simulated payment & refund ledgers and verified post-delivery customer reviews.
- Server-side Gemini AI order summaries and personalized dining insights with strict PII protection and per-user rate limiting.

---

## 3. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Fetch API (`src/lib/api.ts`), Browser `localStorage` *(Note: AI Studio generated a React/Vite SPA rather than 8 separate static HTML files; preserved and wired directly to FastAPI)* |
| **Backend** | Python 3.14, FastAPI, Uvicorn, SQLAlchemy 2.x ORM, Pydantic v2, Pydantic Settings, PyJWT (`HS256`), Bcrypt |
| **Database** | PostgreSQL 17.12 hosted on **Supabase** (`psycopg2-binary`), isolated SQLite for `pytest` automation |
| **AI Integration** | Google Gemini API (`google-genai` Python SDK, `gemini-3.5-flash`), Python-computed metrics, DB-backed 10 req/hour per-user rate limiting |
| **Deployment & Tooling** | Git & GitHub, **Render** (Backend Web Service), **Vercel** (Frontend SPA), **Supabase** (PostgreSQL), Swagger UI (`/docs`) & ReDoc (`/redoc`) |

---

## 4. System Architecture

```text
┌──────────────────────────────┐        HTTPS + Bearer JWT        ┌────────────────────────────────────┐
│  Vercel (React + Vite SPA)   │ ───────────────────────────────► │  Render (FastAPI + Uvicorn)        │
│  campus-bite-teal-theta...   │ ◄─────────────────────────────── │  campus-bite-l1nk.onrender.com     │
│  src/lib/api.ts (Fetch API)  │       JSON + Explicit CORS       │  Auth, RBAC, State Machine, Ledger │
└──────────────────────────────┘                                  └───────────┬──────────────┬─────────┘
                                                                              │              │
                                                      SQLAlchemy + SSL        │              │ google-genai SDK
                                                                              ▼              ▼
                                                                  ┌──────────────────┐  ┌─────────────────┐
                                                                  │ Supabase Postgres │  │ Google Gemini   │
                                                                  │ 10 Normalized     │  │ gemini-3.5-flash│
                                                                  │ Tables            │  │ (Zero PII sent) │
                                                                  └──────────────────┘  └─────────────────┘
```

---

## 5. Folder Structure

```text
Campus-Bite/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── dependencies.py         # Bearer JWT auth + RBAC role guards
│   │   │   └── routes/                 # auth, restaurants, menu, orders, owner, delivery, reviews_refunds, ai
│   │   ├── core/
│   │   │   ├── config.py               # Pydantic Settings + Supabase URI & password normalizer
│   │   │   ├── rate_limiter.py         # DB sliding-window 10/hr AI quota (HTTP 429 + Retry-After)
│   │   │   └── security.py             # Bcrypt hashing + HS256 access/refresh JWT + SHA-256 token hash
│   │   ├── db/
│   │   │   ├── seed.py                 # Idempotent demo accounts, 8 INR menus & sample orders
│   │   │   └── session.py              # SQLAlchemy engine (Supabase pooler ready) + SELECT 1 probe
│   │   ├── models/models.py            # 8 core tables + refresh_tokens + ai_request_logs
│   │   ├── schemas/schemas.py          # Strict Pydantic v2 schemas + safe URL validator
│   │   ├── services/
│   │   │   ├── ai_service.py           # Gemini summary, insights, recommender (PII-stripped)
│   │   │   └── order_service.py        # Transactional checkout, state machine, refunds, serialization
│   │   ├── utils/pagination.py         # Standard { items, page, limit, total } helper
│   │   └── main.py                     # FastAPI entry point, CORS, lifespan, /, /health
│   ├── tests/test_api.py               # 14 automated QA & security pytest suites (isolated DB)
│   ├── .env.example
│   └── requirements.txt
├── docs/                               # Audit, schema, API contract, QA, deployment & interview docs
├── src/
│   ├── assets/images/                  # Campus restaurant & dish photography
│   ├── components/                     # AuthModal, StorefrontView, AIConciergeView, CustomerDashboard, OperationsDashboard
│   ├── lib/api.ts                      # Centralized Fetch client, token refresh rotation & formatting
│   ├── types/campus.ts
│   ├── App.tsx
│   └── main.tsx
├── .env.example
├── .gitignore
├── package.json
├── render.yaml
├── vercel.json
└── README.md
```

---

## 6. User Roles & Features

### Customer (`customer@campus.demo`)
- Register new customer accounts (public registration strictly assigns `customer` role).
- Browse 8 campus restaurants, search restaurants or dishes, filter open kitchens, and inspect INR menus & student reviews.
- Persistent single-restaurant shopping cart (`localStorage` + live pre-checkout availability check).
- Simulated checkout with authoritative backend price calculation and payment ledger entry.
- Track order progress (`placed -> accepted -> preparing -> ready -> assigned -> out_for_delivery -> delivered`), filter by status, edit delivery address (`placed` only), cancel (`placed` only -> automatic simulated refund), view payment ledger, submit 1–5 star reviews (`delivered` only), and request refunds (`delivered` only).
- Run **Gemini AI Order Summary** & **Personalized Insights** (latest 5 orders, 10 req/hour limit) plus **AI Food Concierge**.

### Restaurant Owner (`owner@campus.demo`)
- View real-time database-aggregated KPIs (total, pending, completed, cancelled orders, gross revenue, net revenue) and operational reminders.
- Filter order queue by status, advance orders (`placed -> accepted -> preparing -> ready`), assign verified delivery partners (`ready -> assigned`), cancel eligible pre-delivery orders, and approve/reject refund requests.
- Add dishes, edit dish names/descriptions/prices, toggle availability, soft-delete dishes (preserving past order snapshots), and update restaurant details / open-closed status.

### Delivery Partner (`delivery@campus.demo`)
- View strictly orders assigned to their account (active queue and completed history).
- Inspect restaurant pickup address, customer delivery address, and order items.
- Transition assigned orders `assigned -> out_for_delivery -> delivered`.

---

## 7. Database Schema & ER Diagram

See [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) for full column and constraint details across the 8 core tables (`users`, `restaurants`, `menu_items`, `orders`, `order_items`, `reviews`, `payment_ledger`, `admin_reminder_log`) and 2 supporting security tables (`refresh_tokens`, `ai_request_logs`).

```mermaid
erDiagram
    users ||--o{ restaurants : "owns"
    users ||--o{ orders : "places"
    users ||--o{ orders : "delivers"
    users ||--o{ reviews : "writes"
    users ||--o{ refresh_tokens : "holds"
    users ||--o{ ai_request_logs : "logs"
    restaurants ||--o{ menu_items : "offers"
    restaurants ||--o{ orders : "receives"
    restaurants ||--o{ reviews : "receives"
    restaurants ||--o{ admin_reminder_log : "tracks"
    orders ||--|{ order_items : "contains"
    orders ||--o| reviews : "has"
    orders ||--o{ payment_ledger : "records"
    orders ||--o{ admin_reminder_log : "triggers"
```

---

## 8. Order Lifecycle State Machine

```text
placed ──► accepted ──► preparing ──► ready ──► assigned ──► out_for_delivery ──► delivered
   │          │            │           │           │
   └──────────┴────────────┴───────────┴───────────┴──► cancelled (terminal + simulated refund)
```

- **Customer** can edit address or cancel **only** while `placed`; can review or request refund **only** after `delivered`.
- **Owner** controls `placed -> accepted -> preparing -> ready`, assigns rider (`ready -> assigned`), and can cancel before `out_for_delivery`.
- **Delivery Partner** controls `assigned -> out_for_delivery -> delivered` strictly for orders assigned to them.

---

## 9. API Documentation

Full endpoint specifications are documented in [docs/API_CONTRACT.md](docs/API_CONTRACT.md) and served live via Swagger UI (`/docs`) and ReDoc (`/redoc`):
- **System:** `GET /`, `GET /health`, `GET /docs`, `GET /redoc`
- **Auth:** `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`
- **Restaurants & Menu:** `GET /restaurants`, `GET /restaurants/{id}`, `PATCH /restaurants/{id}`, `GET /restaurants/{id}/menu`, `POST /menu-items`, `PATCH /menu-items/{id}`, `PATCH /menu-items/{id}/availability`, `DELETE /menu-items/{id}`
- **Orders:** `POST /orders`, `GET /orders/my`, `GET /orders/{id}`, `PATCH /orders/{id}/address`, `POST /orders/{id}/cancel`
- **Owner & Delivery:** `GET /owner/orders`, `GET /owner/stats`, `GET /owner/reminders`, `PATCH /orders/{id}/status`, `POST /orders/{id}/assign`, `GET /delivery/partners`, `GET /delivery/orders`, `PATCH /delivery/orders/{id}/status`
- **Reviews & Refunds:** `POST /orders/{id}/review`, `GET /restaurants/{id}/reviews`, `POST /orders/{id}/return`, `PATCH /orders/{id}/return`, `GET /orders/{id}/payments`
- **AI:** `POST /ai/orders`, `POST /ai/recommend`

---

## 10. Local Installation (Windows CMD)

### Backend Setup
```cmd
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
```
Edit `backend/.env` with your Supabase `DATABASE_URL`, a random 64-char hex `JWT_SECRET`, `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`, and `GEMINI_API_KEY`, then start FastAPI:
```cmd
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

### Frontend Setup
```cmd
npm install
copy .env.example .env
npm run dev
```
- Frontend: `http://localhost:5173`
- Backend API & Swagger: `http://localhost:8000/docs`

### Run Automated Backend Tests (Isolated Test DB)
```cmd
cd backend
.venv\Scripts\python.exe -m pytest -v
```

---

## 11. Environment Configuration & Cloud Setup

### Supabase Setup
1. Open your Supabase project -> **Connect** -> copy the **Session pooler** (`5432`) or **Transaction pooler** (`6543`) PostgreSQL URI.
2. URL-encode any special characters in your password (`@` -> `%40`, `#` -> `%23`).
3. Set `DATABASE_URL` in `backend/.env` and Render Environment Variables. SQLAlchemy initializes missing tables non-destructively and runs idempotent demo seeding on startup.

### Gemini Setup
1. Obtain an API key from Google AI Studio and set `GEMINI_API_KEY` on the backend only (`backend/.env` and Render).
2. Set `GEMINI_MODEL=gemini-3.5-flash` and `AI_REQUEST_PER_HOUR=10`.

### Render & Vercel Deployment
- **Render:** Root Directory `backend`, Build `pip install -r requirements.txt`, Start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, Health Check `/health`, `CORS_ORIGINS=https://campus-bite-teal-theta.vercel.app,http://localhost:5173` (see [render.yaml](render.yaml)).
- **Vercel:** Root Directory `.`, Framework `Vite`, Build `npm run build`, Output `dist`, `VITE_API_BASE_URL=https://campus-bite-l1nk.onrender.com` (see [vercel.json](vercel.json)).

---

## 12. Demo Credentials (Isolated Demo Environment)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer** | `customer@campus.demo` | `password123` |
| **Restaurant Owner** | `owner@campus.demo` | `password123` |
| **Delivery Partner** | `delivery@campus.demo` | `password123` |

---

## 13. Test Results & Verification Summary

- **Automated Backend Security & QA Suite (`pytest`):** **14 / 14 passed in 35.37s** on isolated test DB (`test_campus_byte.db`) covering auth, JWT tampering/expiry/rotation, RBAC, 13 IDOR checks, checkout rollback, price tampering prevention, state machine guards, snapshot preservation, reviews, refunds, SQL injection safety, Render URL normalization, and AI 429 rate limiting. See [docs/TEST_REPORT.md](docs/TEST_REPORT.md).
- **Frontend Checks:** `tsc --noEmit` (`0` errors) and `vite build` (`dist/` built cleanly).
- **Live Production Smoke Tests (Vercel + Render + Supabase + Gemini):** Verified `200 OK` on Vercel, `/health` (`database: connected`, `postgresql`, `ai_configured: true`, `gemini-3.5-flash`), `/docs`, production CORS (`https://campus-bite-teal-theta.vercel.app`), all 3 demo logins, customer registration, full order lifecycle, review, refund approval, payment ledger, and live Gemini `summary` + `insights`.
- **Browser UI & Screenshots:** Automated Chrome DevTools check remains **Blocked** (`DevToolsActivePort ENOENT`), and full interactive manual sign-off is pending. `16` live UI PNG screenshots are verified in `screenshots/` (covering 7 of 12 categories, zero exposed secrets); 5 visual categories remain uncaptured (AI order summary, AI personalized insights, Swagger `/docs`, Supabase database tables, Mobile `375px`).

---

## 14. Screenshots (Live Production Capture)

| Screen | Capture File |
| :--- | :--- |
| **Homepage (Hero & Featured)** | [Screenshot 2026-12-12 223642.png](screenshots/Screenshot%202026-12-12%20223642.png) |
| **Homepage (All 8 Restaurants)** | [Screenshot 2026-12-12 223656.png](screenshots/Screenshot%202026-12-12%20223656.png) |
| **Login & Demo Accounts Modal** | [Screenshot 2026-12-12 224242.png](screenshots/Screenshot%202026-12-12%20224242.png) |
| **Restaurant Menu (Pizza Point)** | [Screenshot 2026-12-12 224311.png](screenshots/Screenshot%202026-12-12%20224311.png) |
| **Shopping Cart Drawer** | [Screenshot 2026-12-12 224337.png](screenshots/Screenshot%202026-12-12%20224337.png) |
| **Order Confirmed (Simulated Payment)** | [Screenshot 2026-12-12 224351.png](screenshots/Screenshot%202026-12-12%20224351.png) |
| **Customer Dashboard (`My Orders`)** | [Screenshot 2026-12-12 224426.png](screenshots/Screenshot%202026-12-12%20224426.png) |
| **Owner Order Queue (`Accept`)** | [Screenshot 2026-12-12 224512.png](screenshots/Screenshot%202026-12-12%20224512.png) |
| **Owner Order Queue (`Preparing`)** | [Screenshot 2026-12-12 224528.png](screenshots/Screenshot%202026-12-12%20224528.png) |
| **Owner Order Queue (`Ready`)** | [Screenshot 2026-12-12 224544.png](screenshots/Screenshot%202026-12-12%20224544.png) |
| **Owner Delivery Assignment** | [Screenshot 2026-12-12 224606.png](screenshots/Screenshot%202026-12-12%20224606.png) |
| **Delivery Partner (`Out for Delivery`)** | [Screenshot 2026-12-12 224635.png](screenshots/Screenshot%202026-12-12%20224635.png) |
| **Delivery Partner (`Complete Delivery`)** | [Screenshot 2026-12-12 224648.png](screenshots/Screenshot%202026-12-12%20224648.png) |
| **Customer Delivered + Review/Refund** | [Screenshot 2026-12-12 224720.png](screenshots/Screenshot%202026-12-12%20224720.png) |
| **Customer Refund Request Form** | [Screenshot 2026-12-12 224758.png](screenshots/Screenshot%202026-12-12%20224758.png) |
| **Customer Refund Submitted** | [Screenshot 2026-12-12 224813.png](screenshots/Screenshot%202026-12-12%20224813.png) |

> **Uncaptured Screenshot Categories (5 of 12):** AI Order Summary output, AI Personalized Insights output, Swagger UI (`/docs`), Supabase Database tables, and Mobile Responsive (`375px`) view are not yet present in `screenshots/`. The local screen recording (`screenshots/Campus Bite .mp4`, ~277 MB) is excluded via `.gitignore` (GitHub 100 MB limit) and awaits a hosted link.

---

## 15. Known Limitations & Future Enhancements

### Known Limitations
- **Frontend Framework:** Built with React + Vite + TypeScript rather than 8 separate Vanilla HTML/CSS/JS files.
- **Token Storage:** Stores JWTs in `localStorage` for classroom MVP refresh persistence (`HttpOnly` cookies recommended for production hardening).
- **Simulated Payments:** Uses a database `payment_ledger` rather than a live Razorpay/Stripe gateway.
- **Guest Recommender Limiter:** Authenticated `/ai/orders` uses persistent PostgreSQL `ai_request_logs`, while anonymous `/ai/recommend` guest throttling uses per-process memory.
- **Render Cold Starts:** Free-tier Render instances spin down after ~15 minutes of inactivity (~30–50s first-request wakeup).

### Future Enhancements
- Real payment gateway webhooks (Razorpay/UPI) and `HttpOnly` cookie session transport.
- Live WebSocket / SSE order status push notifications and multi-owner onboarding workflow.
- Full Alembic schema migration versioning for production schema evolution.
