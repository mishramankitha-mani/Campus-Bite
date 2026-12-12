# Campus Byte — Stage 5 Predeployment & Deployment Checklist

**Date:** 2026-12-12  
**Repository Target:** `https://github.com/mishramankitha-mani/Campus-Bite` (`main` branch pushed: commit `38f693f`)  
**Backend Target (Render):** `[PENDING_RENDER_DEPLOYMENT]`  
**Frontend Target (Vercel):** `[PENDING_VERCEL_DEPLOYMENT]`  
**Database (Supabase):** Connected & verified (`PostgreSQL 17.12`)

---

## 1. Predeployment Readiness Verification (Local Verified)

| Check | Status | Actual Evidence |
| :--- | :--- | :--- |
| **Backend Startup (`uvicorn`)** | Passed | `GET /health` -> `200 OK`, `database: connected`, `database_backend: postgresql` |
| **Supabase PostgreSQL Connectivity** | Passed | `PostgreSQL 17.12`, 10 tables created non-destructively, 8 restaurants & 3 roles seeded idempotently |
| **Swagger & ReDoc** | Passed | `GET /docs` (`swagger_ui=True`), `GET /redoc`, `GET /openapi.json` (`32` paths) |
| **Gemini AI Configuration** | Passed | `ai_configured: true`, `gemini_model: gemini-3.5-flash`, live `POST /ai/orders` & `429` rate limit verified |
| **Backend Automated Tests (`pytest`)** | Passed | `13 passed in 13.81s` on isolated `test_campus_byte.db` |
| **Frontend Type Check & Build** | Passed | `tsc --noEmit` (`0` errors), `vite build` (`1.15s` -> `dist/`) |
| **Detected Build/Start Commands** | Verified | Frontend: `npm run build` (`dist/`); Dev: `vite --port 5173`; Backend: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| **`.gitignore` & Secret Hygiene** | Passed | `.env`, `backend/.env`, `*.db`, `.venv/`, `backend/.venv/`, `node_modules/`, `.aistudio/`, `public/assets/aistudio/` excluded; `git ls-files` contains zero secrets |
| **External CLIs (`gh`, `vercel`, `render`)** | Not Installed | No Git remote configured yet; external account logins unavailable in this environment |

---

## 2. Step-by-Step GitHub Push Instructions (Requires Your Approval & Repo URL)

1. Create a new empty repository named **`Campus-Byte`** on GitHub (do **not** initialize with README or `.gitignore` since they already exist locally).
2. Review `git status` locally in **Windows CMD** or **PowerShell** to confirm `.env` and `backend/.env` are NOT listed:
   ```cmd
   git status
   ```
3. Add your GitHub remote and push `master` (or rename branch to `main` first):
   ```cmd
   git branch -M main
   git remote add origin https://github.com/<YOUR-USERNAME>/Campus-Byte.git
   git push -u origin main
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
- [ ] Vercel frontend loads (`200 OK`) with zero console/CORS errors.
- [ ] Render `GET /health` returns `200 OK` (`database: connected`, `database_backend: postgresql`, `ai_configured: true`).
- [ ] Render `GET /docs` Swagger UI loads cleanly.
- [ ] Customer registration (`POST /auth/register`) creates account and persists across page refresh.
- [ ] All 3 demo roles log in (`customer@campus.demo`, `owner@campus.demo`, `delivery@campus.demo` / `password123`).
- [ ] Customer browses restaurants/menus, adds to cart, places order (`POST /orders`).
- [ ] Owner processes order (`accepted -> preparing -> ready -> assigned`).
- [ ] Delivery partner completes delivery (`out_for_delivery -> delivered`).
- [ ] Customer sees `Delivered` status, submits review (`POST /orders/{id}/review`), requests refund (`POST /orders/{id}/return`).
- [ ] Owner approves refund (`PATCH /orders/{id}/return`), payment ledger shows `payment` + `refund`.
- [ ] Gemini AI Order Summary & Personalized Insights return `200 OK` (`POST /ai/orders`).
- [ ] Data persists after browser refresh and backend restart.

---

## 6. Verified Live URLs & Remaining Blockers

- **GitHub Repository URL:** `https://github.com/mishramankitha-mani/Campus-Bite` (`main` pushed at `38f693f`)
- **Render Backend URL:** `[PENDING_RENDER_DEPLOYMENT]`
- **Swagger Docs URL:** `[PENDING_RENDER_DEPLOYMENT]/docs`
- **Vercel Frontend URL:** `[PENDING_VERCEL_DEPLOYMENT]`
- **Remaining Blockers:** Render web service creation, Vercel project creation, and post-deployment live smoke tests require your dashboard execution (CLIs `render` and `vercel` are not installed/authenticated in this environment). Live Chrome responsive screenshots also remain pending enabling `chrome://inspect/#remote-debugging`.
