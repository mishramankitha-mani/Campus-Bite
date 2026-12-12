# Campus Byte — Prioritized Implementation Plan

**Created:** 2026-12-12 (Stage 0)  
**Priority Goal:** Achieve a working, secure, tested, and deployed FastAPI + Supabase + Gemini MVP before the submission deadline.

---

## Phase 0: Architectural Decision & Git Checkpoint (Immediate)
1. **Confirm Frontend Strategy with User:**
   - **Option A (Recommended for Urgent Deadline):** Keep existing React 19 + TypeScript + Vite UI in `src/`, disconnect Express `server.ts` mock, wire `src/lib/api.ts` directly to FastAPI (`VITE_API_BASE_URL`), and deploy `dist/` to Vercel.
   - **Option B (Strict Lecture Folder Migration):** Rewrite frontend into 8 static HTML/CSS/Vanilla JS files under `frontend/`.
2. **Initialize Local Git Repository Checkpoint:**
   - Verify `.gitignore` excludes `.env*`, `.venv/`, `node_modules/`, `*.db`, `dist/`.
   - Create initial baseline commit before code modifications.

## Phase 1: Backend Startup & Supabase Connectivity (Stage 2)
1. Create Python virtual environment `backend/.venv` and install `backend/requirements.txt` (verify Python 3.14 wheel compatibility; adjust pins minimally only if required).
2. Create `backend/.env` privately (user supplies Supabase `DATABASE_URL` and `GEMINI_API_KEY`; generate strong 32-byte hex `JWT_SECRET`).
3. Start Uvicorn (`uvicorn app.main:app --reload`) and verify `GET /`, `GET /health` (`"database": "connected"`), `GET /docs`, and idempotent table creation + demo seed data in Supabase.
4. Fix backend schema & AI gaps:
   - Enrich `OrderResponse` (`restaurant_name`, `restaurant_address`, `customer_name`, `delivery_partner_name`, `has_review`), `RestaurantResponse` (`average_rating`, `review_count`, `dish_count`), `ReviewResponse` (`customer_name`), `AIOrderAnalysisResponse` (`remaining_quota`, `metrics`), and `AIRecommendResponse` (`remaining_quota`).
   - Add per-user/client rate limiting to `POST /ai/recommend` and fix non-veg keyword filtering in `generate_food_recommendations`.
   - Update `CORS_ORIGINS` in `config.py` / `.env.example` to include Vite dev origin (`http://localhost:5173`) alongside `http://localhost:5500`.
5. Produce `docs/DATABASE_SCHEMA.md`, `docs/API_CONTRACT.md`, and `docs/STAGE_2_BACKEND_REPORT.md`.

## Phase 2: Frontend Completion & Full-Stack Integration (Stages 1 & 3)
1. Install Node dependencies (`npm install` via `npm.cmd`) for Vite frontend.
2. Refactor `src/lib/api.ts`:
   - Configurable `VITE_API_BASE_URL` (default `http://localhost:8000` in dev), removing hardcoded `/api` prefix.
   - Implement `getToken()`, `getRefreshToken()`, `saveSession()`, `clearSession()`, `refreshAccessToken()`, `getCurrentUser()`.
   - Persist auth session in `localStorage` for classroom MVP refresh continuity (documented in security notes).
3. Fix frontend functional gaps:
   - Persist shopping cart in `localStorage` in `src/App.tsx` and validate against live menu availability.
   - Add **Edit Menu Item** (name, description, price) and **Edit Restaurant Info** forms plus **Order Status Filter** in `OperationsDashboard.tsx`.
   - Update `package.json` scripts so Vite frontend runs cleanly standalone (`vite` on port 5173) against FastAPI (port 8000), deprecating `server.ts` mock.
4. Execute complete end-to-end integration test in browser against FastAPI + Supabase:
   - Registration -> Login -> Browse -> Cart -> Checkout -> Owner Accept/Prepare/Ready/Assign -> Delivery Out for Delivery/Delivered -> Customer Review & Refund -> Owner Approve Refund -> Payment Ledger -> Gemini AI Summary & Insights -> 11th AI request HTTP 429 check.
5. Verify responsive layouts at `375px`, `768px`, `1024px`, `1440px` and zero console errors.
6. Produce `docs/STAGE_1_FRONTEND_REPORT.md` and `docs/STAGE_3_INTEGRATION_REPORT.md`.

## Phase 3: Automated QA & Security Hardening (Stage 4)
1. Expand `backend/tests/test_api.py` (isolated SQLite test DB) to cover all 28+ scenarios from Section 38:
   - Auth negative tests (401/403/409/422, expired/tampered/wrong-type JWT), IDOR/cross-user access, checkout tampering & rollback, state machine invalid transitions, duplicate reviews/refunds, historical price snapshot preservation, AI isolation, rate limit (11th -> 429), Gemini 503 error handling.
2. Run `pytest -v`, TypeScript check (`tsc --noEmit`), Vite production build (`vite build`), and browser QA.
3. Verify live Gemini API call (outside mocked pytest) when `GEMINI_API_KEY` is provided.
4. Capture all required UI & Swagger screenshots in `screenshots/`.
5. Produce `docs/TEST_REPORT.md`.

## Phase 4: Production Deployment & Final Submission (Stages 5 & 6)
1. Verify `docs/DEPLOYMENT_CHECKLIST.md` and `.gitignore` (zero tracked secrets).
2. Push clean repository `Campus-Byte` to GitHub (with user approval).
3. Deploy FastAPI backend to Render (`root: backend`, `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, `/health`) with Supabase `DATABASE_URL` & production `CORS_ORIGINS`.
4. Deploy frontend to Vercel (`VITE_API_BASE_URL=https://<render-url>`).
5. Perform production smoke testing across all 3 roles + Gemini AI + CORS + persistence.
6. Finalize `README.md`, `docs/DEMO_VIDEO_SCRIPT.md`, `docs/INTERVIEW_PREPARATION.md`, and `docs/FINAL_SUBMISSION.md`.
