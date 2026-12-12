# Campus Byte — AI-Powered Campus Restaurant Ordering & Delivery Management System

**Author:** Mani Mishra

## 1. Project Overview & Business Objective

Campus Byte is a full-stack, role-based food ordering and delivery management platform designed for college campuses. It connects **Customers**, **Restaurant Owners**, and **Delivery Partners** through a secure FastAPI backend backed by **Supabase PostgreSQL**, complete with transactional simulated payments, strict order state machine enforcement, operational reminders, and **Google Gemini** customer order analytics.

## 2. Technology Stack

- **Backend:** Python 3.11+, FastAPI, Uvicorn, SQLAlchemy 2.0 ORM, Pydantic v2, Pydantic Settings, PyJWT, Bcrypt
- **Database:** Supabase PostgreSQL (`psycopg2-binary`), SQLite fallback for automated pytest runs
- **AI Integration:** Google Gemini API (`google-genai` Python SDK, `gemini-2.5-flash`) with per-user database-backed rate limiting (10 req/hour)
- **Live Preview & Studio:** React + Vite + Express (port 3000) mirroring the complete Campus Byte REST API contract with live interactive workflows and built-in FastAPI code browser
- **Deployment Targets:** Render (FastAPI backend), Vercel (frontend), Supabase (PostgreSQL)

## 3. Folder Structure (Backend)

```
backend/
├── app/
│   ├── main.py                # FastAPI app, CORS, lifespan seeding, GET /, GET /health
│   ├── core/
│   │   ├── config.py          # Pydantic Settings + Supabase URL sslmode normalizer
│   │   ├── security.py        # Bcrypt hashing + distinct access/refresh JWT helpers
│   │   └── rate_limiter.py    # Persistent DB sliding-window 10/hr AI quota (HTTP 429)
│   ├── db/
│   │   ├── session.py         # SQLAlchemy engine (Supabase pooler ready) + SELECT 1 probe
│   │   └── seed.py            # Idempotent demo accounts, Indian INR menus & sample orders
│   ├── models/models.py       # 8 core tables + refresh_tokens + ai_request_logs
│   ├── schemas/schemas.py     # Strict Pydantic v2 request/response schemas
│   ├── services/
│   │   ├── order_service.py   # 14-step transactional checkout, state machine & refunds
│   │   └── ai_service.py      # google-genai summary & insights (PII-stripped, Python math)
│   ├── api/
│   │   ├── dependencies.py    # Bearer JWT verification + RBAC role guards
│   │   └── routes/            # auth, restaurants, menu, orders, owner, delivery, reviews_refunds, ai
│   └── utils/pagination.py    # Standard { items, page, limit, total } helper
├── tests/test_api.py          # Pytest integration suite
├── requirements.txt
└── .env.example
```

## 4. Exact Windows Command Prompt (CMD) Setup

> Note: `Copy-Item` is a PowerShell cmdlet and fails in Windows CMD. Use `copy` in CMD.

### Backend (Windows CMD)

```cmd
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
notepad .env
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

### Run Backend Tests (Windows CMD)

```cmd
cd backend
.venv\Scripts\python.exe -m pytest -v
```

### Local URLs

- Backend Root: `http://localhost:8000/`
- Health Check (Live DB Probe): `http://localhost:8000/health`
- Swagger API Docs: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## 5. Connecting to Supabase PostgreSQL

1. Open your Supabase project -> **Connect** -> **Transaction pooler** (recommended for Render / IPv4).
2. Copy the URI and paste it into `backend/.env` as `DATABASE_URL`:
   ```env
   DATABASE_URL=postgresql://postgres.[PROJECT-REF]:[DB-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?sslmode=require
   ```
3. Generate a strong `JWT_SECRET` in CMD:
   ```cmd
   .venv\Scripts\python.exe -c "import secrets; print(secrets.token_hex(32))"
   ```
4. Start Uvicorn — SQLAlchemy automatically creates all 10 tables non-destructively and runs idempotent demo seeding on startup.

## 6. Demo Account Credentials (Isolated Demo Environment)

| Role | Email | Password |
| :--- | :--- | :--- |
| Customer | `customer@campus.demo` | `password123` |
| Restaurant Owner | `owner@campus.demo` | `password123` |
| Delivery Partner | `delivery@campus.demo` | `password123` |

## 7. Order Lifecycle State Machine

```
placed -> accepted -> preparing -> ready -> assigned -> out_for_delivery -> delivered
```

- **Customer:** Places order, updates address (`placed` only), cancels (`placed` only -> auto simulated refund), reviews & requests refunds (`delivered` only).
- **Restaurant Owner:** Accepts, prepares, marks ready, assigns delivery partner (`ready -> assigned`), cancels (`placed` through `assigned`), approves/rejects refund requests.
- **Delivery Partner:** Views only assigned orders, transitions `assigned -> out_for_delivery -> delivered`.

## 8. Render Backend Deployment Settings

- **Service Type:** Web Service (`Python`)
- **Root Directory:** `backend`
- **Build Command:** `pip install -r requirements.txt`
- **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- **Health Check Path:** `/health`
- **Environment Variables:** `DATABASE_URL`, `JWT_SECRET`, `JWT_ALGORITHM=HS256`, `JWT_EXPIRE_MINUTES=30`, `JWT_REFRESH_EXPIRE_DAYS=7`, `CORS_ORIGINS=https://your-vercel-app.vercel.app`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`, `AI_REQUEST_PER_HOUR=10`

## 9. Deployment Placeholders

- **Live Frontend URL:** `[PENDING_VERCEL_DEPLOYMENT]`
- **Live Backend URL:** `[PENDING_RENDER_DEPLOYMENT]`
- **Swagger Docs URL:** `[PENDING_RENDER_DEPLOYMENT]/docs`
- **Demo Video Link:** `[PENDING_RECORDING]`
