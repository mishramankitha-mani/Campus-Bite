# Campus Byte — Stage 5 Predeployment & Deployment Checklist

**Date:** 2026-12-12  
**Repository Target:** `https://github.com/mishramankitha-mani/Campus-Bite` (`main` branch connected & synchronized)  
**Backend Target (Render):** `https://campus-bite-l1nk.onrender.com` (Verified `200 OK`!)  
**Swagger Docs URL:** `https://campus-bite-l1nk.onrender.com/docs` (Verified `200 OK`!)  
**Frontend Target (Vercel):** `https://campus-bite-teal-theta.vercel.app` (Verified `200 OK`!)  
**Database (Supabase):** Connected & verified (`PostgreSQL 17.12`)

---

## 1. Predeployment Readiness Verification (Local Verified)

| Check | Status | Actual Evidence |
| :--- | :--- | :--- |
| **Backend Startup (`uvicorn`)** | Passed | `GET /health` -> `200 OK`, `database: connected`, `database_backend: postgresql` |
| **Supabase PostgreSQL Connectivity** | Passed | `PostgreSQL 17.12`, 10 tables created non-destructively, 8 restaurants & 3 roles seeded idempotently |
| **Swagger & ReDoc** | Passed | `GET /docs` (`swagger_ui=True`), `GET /redoc`, `GET /openapi.json` (`32` paths) |
| **Gemini AI Configuration** | Passed | `ai_configured: true`, `gemini_model: gemini-3.5-flash`, live `POST /ai/orders` & `429` rate limit verified |
| **Backend Automated Tests (`pytest`)** | Passed | `14 passed in 35.37s` on isolated `test_campus_byte.db` |
| **Frontend Type Check & Build** | Passed | `tsc --noEmit` (`0` errors), `vite build` (`dist/`) |
| **Detected Build/Start Commands** | Verified | Frontend: `npm run build` (`dist/`); Dev: `vite --port 5173`; Backend: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **`.gitignore` & Secret Hygiene** | Passed | `.env`, `backend/.env`, `*.db`, `.venv/`, `backend/.venv/`, `node_modules/`, `.aistudio/`, `public/assets/aistudio/`, `*.mp4` excluded; `git ls-files` contains zero secrets |
| **GitHub Repository (`origin`)** | Passed | Connected to `https://github.com/mishramankitha-mani/Campus-Bite.git` (`main`); pushed cleanly |

---

## 2. GitHub Synchronization Commands (Windows PowerShell / CMD)

1. Confirm working tree hygiene before committing (confirm `.env`, `backend/.env`, `*.db`, `.venv/`, `node_modules/`, and `*.mp4` are excluded):
   ```cmd
   git status
   ```
2. Commit and push updates to `origin/main` (note: on Windows networks where Schannel fails TLS trust check, OpenSSL backend avoids bypassing SSL verification):
   ```cmd
   git -c http.sslBackend=openssl push origin main
   ```

---

## 3. Step-by-Step Render Backend Deployment

*(Configuration file [render.yaml](file:///c:/Users/PC/Desktop/project/campus-byte%20AI/render.yaml) is already included at repo root.)*

1. Log in to **Render Dashboard** -> **New +** -> **Web Service** -> connect your **`Campus-Byte`** GitHub repository.
2. Set exact service settings:
   - **Name:** `campus-byte-api`
   - **Runtime:** `Python 3`
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/health`
3. Add these **Environment Variables** privately in Render:
   - `DATABASE_URL`: Your Supabase **Transaction Pooler** (`port 6543`) or **Session Pooler** (`port 5432`) PostgreSQL URI *(with any special password characters like `@` URL-encoded as `%40`)*.
   - `JWT_SECRET`: Generate a fresh 64-character hex string (`python -c "import secrets; print(secrets.token_hex(32))"`).
   - `JWT_ALGORITHM`: `HS256`
   - `JWT_EXPIRE_MINUTES`: `30`
   - `JWT_REFRESH_EXPIRE_DAYS`: `7`
   - `CORS_ORIGINS`: `http://localhost:5173` *(update immediately after Vercel deploy to include `https://your-vercel-app.vercel.app`, with NO trailing slash)*.
   - `GEMINI_API_KEY`: Your Google Gemini API key.
   - `GEMINI_MODEL`: `gemini-3.5-flash`
   - `AI_REQUEST_PER_HOUR`: `10`
4. Click **Deploy Web Service**, monitor build/startup logs, and verify `https://<your-render-url>.onrender.com/health` returns `200 OK` with `"database": "connected"` and `"database_backend": "postgresql"`, and `https://<your-render-url>.onrender.com/docs` loads Swagger UI.

---

## 4. Step-by-Step Vercel Frontend Deployment

*(Configuration file [vercel.json](file:///c:/Users/PC/Desktop/project/campus-byte%20AI/vercel.json) is already included at repo root.)*

1. Log in to **Vercel Dashboard** -> **Add New...** -> **Project** -> import **`Campus-Byte`**.
2. Confirm detected project settings:
   - **Root Directory:** `.` (repository root)
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add **Environment Variable** (NEVER add `GEMINI_API_KEY` or `DATABASE_URL` to Vercel!):
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com` *(exact HTTPS URL of your Render backend, no trailing slash)*.
4. Click **Deploy** and note your live Vercel URL (`https://<your-app>.vercel.app`).
5. **Update Render CORS:** Return to Render -> `campus-byte-api` -> **Environment** -> set:
   ```text
   CORS_ORIGINS=https://<your-app>.vercel.app,http://localhost:5173
   ```
   Save changes so Render restarts with the live Vercel origin allowed.

---

## 5. Post-Deployment Production Smoke Testing Checklist

Once both services are live, run every check below (either in browser or let me run API smoke checks against your live URLs):
- [x] Vercel frontend loads (`200 OK`, built JS points to `https://campus-bite-l1nk.onrender.com`) with zero CORS errors.
- [x] Render `GET /health` returns `200 OK` (`database: connected`, `database_backend: postgresql`, `ai_configured: true`, `gemini_model: gemini-3.5-flash`).
- [x] Render `GET /docs` Swagger UI loads cleanly (`200 OK`).
- [x] Customer registration (`POST /auth/register`) creates account (`201`) and persists.
- [x] All 3 demo roles log in (`customer@campus.demo`, `owner@campus.demo`, `delivery@campus.demo` / `password123`) (`200 OK`).
- [x] Customer browses restaurants/menus (`8` restaurants), adds to cart, places order (`POST /orders` -> `201`).
- [x] Owner processes order (`accepted -> preparing -> ready -> assigned`, `200 OK`).
- [x] Delivery partner completes delivery (`out_for_delivery -> delivered`, `200 OK`).
- [x] Customer sees `delivered` status, submits review (`201`), requests refund (`200`).
- [x] Owner approves refund (`200`), `payment_status: refunded`, payment ledger shows `payment` + `refund`.
- [x] Gemini AI Order Summary & Personalized Insights return `200 OK` (`POST /ai/orders`).
- [x] Data persists in Supabase PostgreSQL after re-fetch (`GET /orders/6`).

---

## 6. Verified Live URLs & Remaining Blockers

- **GitHub Repository URL:** `https://github.com/mishramankitha-mani/Campus-Bite`
- **Render Backend URL:** `https://campus-bite-l1nk.onrender.com` (Live & verified `200 OK`)
- **Swagger Docs URL:** `https://campus-bite-l1nk.onrender.com/docs` (Live & verified `200 OK`)
- **Vercel Frontend URL:** `https://campus-bite-teal-theta.vercel.app` (Live & verified `200 OK` + CORS verified)
- **Demo Video URL:** `https://drive.google.com/file/d/1gubZOOhtTO7ifVW0LJYwwFRwdCuv-0dl/view?usp=sharing` (Verified live `200 OK`)
- **Remaining Non-Deployment Items:** Production stack and demo video are live and verified. `16` live UI PNGs are committed in `screenshots/` (7 of 12 categories); 5 optional screenshot categories (AI order summary, AI personalized insights, Swagger `/docs`, Supabase DB tables, Mobile `375px`) and explicit interactive manual browser test sign-off remain pending.
