# Campus Byte — Final Submission Readiness Package

## 1. Project Name
**Campus Byte** — AI-Powered Campus Restaurant Ordering & Delivery Management System

## 2. Author
**Mani Mishra**

## 3. Project Description
Campus Byte is a full-stack, role-based restaurant ordering and delivery management platform for college campuses supporting **Customers**, **Restaurant Owners**, and **Delivery Partners**. It enforces a strict 7-stage order lifecycle (`placed -> accepted -> preparing -> ready -> assigned -> out_for_delivery -> delivered`, plus `cancelled`), backend price calculation, immutable historical order-item snapshots, simulated payment & refund ledgers, verified customer reviews, operational reminders, and Google Gemini AI order summaries and personalized dining insights with per-user hourly rate limiting.

## 4. Actual Technology Stack
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Fetch API (`src/lib/api.ts`), browser `localStorage`
- **Backend:** Python 3.14, FastAPI, Uvicorn, Pydantic v2, Pydantic Settings
- **Database & ORM:** PostgreSQL 17.12 hosted on **Supabase**, SQLAlchemy 2.x ORM (`psycopg2-binary`), isolated SQLite for automated `pytest` runs
- **Authentication & Security:** HS256 JWT access tokens (30m) & refresh tokens (7d) with DB rotation/revocation (`PyJWT`), `Bcrypt` password hashing (12 rounds), RBAC & resource ownership checks
- **AI Integration:** Google Gemini API via official `google-genai` Python SDK (`gemini-3.5-flash`), deterministic Python metrics, PII-stripped prompts, DB-backed 10 req/hour rate limiter
- **Deployment:** Git & GitHub, **Render** (FastAPI Web Service), **Vercel** (Frontend SPA), **Supabase** (Managed PostgreSQL), Swagger UI (`/docs`)

## 5. GitHub Repository URL
https://github.com/mishramankitha-mani/Campus-Bite

## 6. Vercel Live Frontend URL
https://campus-bite-teal-theta.vercel.app

## 7. Render Live Backend URL
https://campus-bite-l1nk.onrender.com

## 8. Swagger Documentation URL
https://campus-bite-l1nk.onrender.com/docs

## 9. Health Endpoint URL
https://campus-bite-l1nk.onrender.com/health  
*(Verified live response: `200 OK`, `status: "healthy"`, `database: "connected"`, `database_backend: "postgresql"`, `ai_configured: true`, `gemini_model: "gemini-3.5-flash"`)*

## 10. Verified Customer Demo Credentials
- **Email:** `customer@campus.demo`
- **Password:** `password123`
- **Role:** `customer` (`200 OK` verified in local and production smoke tests)

## 11. Verified Restaurant Owner Demo Credentials
- **Email:** `owner@campus.demo`
- **Password:** `password123`
- **Role:** `owner` (`200 OK` verified in local and production smoke tests)

## 12. Verified Delivery Partner Demo Credentials
- **Email:** `delivery@campus.demo`
- **Password:** `password123`
- **Role:** `delivery` (`200 OK` verified in local and production smoke tests)

## 13. Requirement Coverage
*(Evaluated strictly against the 26 audited requirements in `docs/REQUIREMENT_MATRIX.md`)*
- **Total Requirements:** 26
- **Fully Implemented:** 25 (`REQ-002`–`REQ-026`)
- **Partially Implemented / Requirement Deviation:** 1 (`REQ-001` — React + TypeScript + Vite SPA instead of 8 separate Vanilla HTML/JS files)
- **Missing:** 0
- **Test Status Breakdown:**
  - **Passed:** 15 (`REQ-011`–`REQ-024`, `REQ-026`)
  - **Blocked (Automated Chrome UI):** 10 (`REQ-002`–`REQ-010`, `REQ-025` — verified via `tsc --noEmit`, `vite build`, HTTP probes, and live Vercel bundle check; interactive Chrome DevTools automation blocked by `DevToolsActivePort ENOENT`)
  - **Not Tested:** 1 (`REQ-001` Vanilla JS alternative)

## 14. Actual Test Results
- **Backend Automated QA & Security Suite (`backend/tests/test_api.py`):** **14 / 14 Passed**, 0 Failed (`35.37s` on isolated `test_campus_byte.db`)
- **Frontend Build & Type Safety:** `tsc --noEmit` (**0 errors**), `vite build` (**Passed**)
- **Local Live E2E (Supabase PostgreSQL 17.12 + Gemini `gemini-3.5-flash`):** **Passed** (CORS, registration, refresh rotation, address edit, cancel + refund, full lifecycle, review, refund approval, payment ledger, Gemini summary & insights, 11th-request `HTTP 429` + `Retry-After`)
- **Live Production Smoke Tests (`https://campus-bite-teal-theta.vercel.app` + `https://campus-bite-l1nk.onrender.com`):** **Passed** (Vercel `200 OK`, Render `/health` `200 OK`, `/docs` `200 OK`, CORS preflight `200 OK`, all 3 demo logins `200 OK`, customer registration `201`, full lifecycle + review + refund + ledger `200`/`201`, Gemini `summary` + `insights` `200 OK`)
- **Browser DevTools Automation:** **Blocked** (`DevToolsActivePort ENOENT` — Chrome remote debugging not enabled on host)

## 15. Known Limitations
1. **Simulated Payments:** Payments and refunds are recorded in `payment_ledger` without a live external payment gateway.
2. **Session Storage (`localStorage`):** Classroom MVP stores JWTs and cart in `localStorage` for refresh persistence rather than `HttpOnly` Secure cookies.
3. **Render Free Tier Cold Starts:** Free-tier Render services sleep after ~15 minutes idle, causing a ~30–50s wakeup delay on the first request.
4. **Anonymous AI Concierge Limiter:** Authenticated `/ai/orders` uses persistent PostgreSQL `ai_request_logs`, while anonymous guest calls to `/ai/recommend` use an in-memory per-IP sliding window.
5. **Unused Preview File:** `server.ts` remains in the repository as an unused preview artifact; `package.json` `dev`/`start` run Vite directly against FastAPI.

## 16. Technology Deviations
- **Frontend Stack Deviation (`REQ-001`):** The original lecture template specified HTML5, CSS3, and Vanilla JavaScript ES6+ across 8 separate `.html` pages (`frontend/`). Google AI Studio generated a **React 19 + TypeScript + Vite 8 + Tailwind CSS v4 SPA** (`src/`). To preserve UI quality and meet the urgent submission deadline safely, the React/Vite SPA was retained, wired directly to FastAPI, and deployed to Vercel. *(Note: Backend FastAPI, SQLAlchemy, PostgreSQL/Supabase, PyJWT, Bcrypt, and `google-genai` SDK match the lecture stack 100%.)*

## 17. Manual Verification Checklist (For Blocked Chrome UI Scenarios)
Because automated Chrome DevTools inspection hit `DevToolsActivePort ENOENT`, manually verify these items in your browser at `https://campus-bite-teal-theta.vercel.app` (and check F12 Console/Network for zero errors):
- [ ] Open `https://campus-bite-teal-theta.vercel.app` and verify all 8 restaurant cards, hero image, dish search, and `"Open now"` filter load cleanly.
- [ ] Test mobile (`375px`), tablet (`768px`), laptop (`1024px`), and desktop (`1440px`) widths in Browser DevTools (`Ctrl+Shift+M`) for zero horizontal overflow or overlapping text.
- [ ] Sign in as `customer@campus.demo`, add items to cart, refresh the page (`F5`) to confirm cart & login persist, place an order, edit address (`placed`), and test status filter pills on **My Orders**.
- [ ] Sign in as `owner@campus.demo`, verify KPI strip, **Order Queue** status filter & transitions (`Accept -> Preparing -> Ready -> Assign`), **Menu Management** (Add, Edit Dish, Toggle Availability, Archive, Edit Restaurant Info), and **Reminders**.
- [ ] Sign in as `delivery@campus.demo`, verify **Active Deliveries** (`Out for Delivery -> Complete Delivery`) and **Completed History**.
- [ ] Sign back in as Customer, submit a **Review**, **Request Refund**, approve it as Owner, verify **Payment Ledger**, and click **Generate Order Summary** & **Generate Personalized Insights**.

## 18. Screenshots Status (`screenshots/`)
**Verified Present (`16` PNGs covering `7` of `12` categories, zero exposed secrets):**
- Homepage (`Screenshot 2026-12-12 223642.png`, `223656.png`)
- Login / Registration Modal (`Screenshot 2026-12-12 224242.png`)
- Restaurant Menu (`Screenshot 2026-12-12 224311.png`)
- Shopping Cart Drawer & Order Confirmed (`Screenshot 2026-12-12 224337.png`, `224351.png`)
- Customer Dashboard & Refund Flow (`Screenshot 2026-12-12 224426.png`, `224720.png`, `224758.png`, `224813.png`)
- Owner Dashboard (`Screenshot 2026-12-12 224512.png`, `224528.png`, `224544.png`, `224606.png`)
- Delivery Partner Dashboard (`Screenshot 2026-12-12 224635.png`, `224648.png`)

**Missing Categories (`5` of `12` not yet captured):**
- AI Order Summary output
- AI Personalized Insights output
- Swagger UI (`https://campus-bite-l1nk.onrender.com/docs`)
- Supabase Database tables
- Mobile Responsive Layout (`375px`)

## 19. Demo Video Link Status
- **Demo Video URL:** `[PENDING_UPLOAD_URL]`  
  *(Local recording `screenshots/Campus Bite .mp4` (277 MB) exists locally and is excluded by `.gitignore` due to GitHub's 100 MB limit; upload to Google Drive / YouTube / Loom and insert URL. Script: [docs/DEMO_VIDEO_SCRIPT.md](DEMO_VIDEO_SCRIPT.md).)*

## 20. Final Submission Readiness
**CONDITIONALLY READY** — All backend, database, security, Gemini AI, automated tests (`14/14` pytest), GitHub repository, Render backend, Vercel frontend, production CORS, live production smoke tests, and `16` live UI PNG screenshots are **complete and verified**. Final closure still notes: (1) interactive Chrome automation blocked (`DevToolsActivePort ENOENT`) with explicit manual test sign-off not yet recorded, (2) 5 optional screenshot categories uncaptured, and (3) hosted demo video URL pending upload (`[PENDING_UPLOAD_URL]`).
