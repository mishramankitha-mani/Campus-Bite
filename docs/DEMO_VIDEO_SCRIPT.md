# Campus Byte — Demonstration Video Script (7–10 Minutes)

**Presenter:** Mani Mishra  
**Target Duration:** ~8–9 minutes  
**Pre-Recording Checklist:**
- Open `https://campus-bite-teal-theta.vercel.app` (warm up Render by visiting `https://campus-bite-l1nk.onrender.com/health` 30 seconds before recording).
- Open Swagger UI in a second browser tab: `https://campus-bite-l1nk.onrender.com/docs`.
- Open GitHub repo in a third tab: `https://github.com/mishramankitha-mani/Campus-Bite`.
- Open Supabase Table Editor in a fourth tab (keep connection strings/secrets hidden!).

---

### 0:00 – 0:50 | 1. Introduction & Business Problem
- **Screen:** Live Homepage (`https://campus-bite-teal-theta.vercel.app`).
- **Narration:**
  > "Hello, I am Mani Mishra, and this is **Campus Byte**, an AI-powered campus restaurant ordering and delivery management system. On college campuses, food ordering across multiple hostel canteens and food points is often fragmented—students don't know when kitchens are open or when food is ready, restaurant owners track orders manually, and delivery coordination is ad hoc. Campus Byte unifies all three roles—**Customers**, **Restaurant Owners**, and **Delivery Partners**—into one verified full-stack platform."

### 0:50 – 1:45 | 2. Technology Stack & Architecture
- **Screen:** Brief architecture overview or GitHub `README.md` architecture section.
- **Narration:**
  > "For the frontend, we have a responsive React, TypeScript, Vite, and Tailwind CSS application deployed on **Vercel**. It communicates over HTTPS with a modular **Python FastAPI** backend hosted on **Render**, backed by **SQLAlchemy 2 ORM** and **PostgreSQL 17 on Supabase**. Security uses **Bcrypt** password hashing and **HS256 JWT** access and refresh tokens with rotation. On the AI side, the backend integrates the official **Google Gen AI Python SDK (`google-genai`)** using `gemini-3.5-flash` with deterministic Python financial calculations and per-user rate limiting."

### 1:45 – 3:30 | 3. Customer Registration, Browsing & Ordering
- **Screen:** Vercel Storefront -> Sign In Modal -> Register / Demo Customer Login -> Dosa Point Menu -> Cart Drawer.
- **Actions & Narration:**
  1. Show the 8 seeded campus restaurants (`Dosa Point`, `Pizza Point`, `Non Veg Point`, etc.), search bar (search `"biryani"` or `"dosa"`), and `"Open now"` filter.
  2. Click **Sign In** -> show **Register (Customer)** tab (explain that public registration strictly enforces `customer` role on the backend) and sign in with `customer@campus.demo`.
  3. Open **Dosa Point**, add 2 dishes to cart, demonstrate adding a dish from another restaurant triggers the **single-restaurant cart replacement rule**, refresh the browser to show cart & session persistence, then enter delivery address (`Hostel Block B, Room 214`) and place the order (`Pay & Place Order`).
  4. Mention: *"Notice the client never sends prices—the FastAPI backend fetches authoritative INR prices from PostgreSQL, computes the subtotal with `Decimal`, snapshots item names/prices into `order_items`, and logs a simulated payment in `payment_ledger` inside one atomic transaction."*

### 3:30 – 4:45 | 4. Customer Address Edit & Cancellation vs. Owner Processing
- **Screen:** **My Orders** tab -> switch to **Restaurant Owner** (`owner@campus.demo`).
- **Actions & Narration:**
  1. On **My Orders**, show the 7-step progress bar and status filter pills. Demonstrate **Edit Address** while the order is in `placed` status.
  2. Click **Switch Account** -> sign in as **Restaurant Owner** (`owner@campus.demo`).
  3. Show the real database-aggregated KPI strip (Total Orders, Pending, Completed, Cancelled, Gross Revenue, Net Revenue) and **Reminders** tab.
  4. In **Order Queue**, transition the new order step-by-step: **Accept Order** -> **Mark Preparing** -> **Mark Ready for Pickup** -> select `Rohan Verma` and click **Assign Delivery Partner**.
  5. Open **Menu Management**, toggle a dish Sold Out / Available, edit a dish price (noting historical `order_items` snapshots remain untouched!), and show **Edit Restaurant Info**.

### 4:45 – 5:45 | 5. Delivery Partner Workflow
- **Screen:** Switch Account -> **Delivery Partner** (`delivery@campus.demo`).
- **Actions & Narration:**
  1. Explain strict isolation: *"Delivery partners only see orders explicitly assigned to their account via `GET /delivery/orders`."*
  2. Show restaurant pickup address, customer drop-off location, and items.
  3. Click **Mark Out for Delivery**, then **Complete Delivery**, and show it move to **Completed History**.

### 5:45 – 7:00 | 6. Customer Review, Refund Request, Owner Approval & Payment Ledger
- **Screen:** Switch back to Customer -> **My Orders** -> Owner -> back to Customer.
- **Actions & Narration:**
  1. Refresh **My Orders** and see the order is now `Delivered`.
  2. Submit a 5-star **Review** (`Write Review`), noting duplicate reviews are blocked (`409 Conflict`) by both API and DB unique constraint.
  3. Click **Request Refund**, enter a reason, and submit.
  4. Switch briefly to **Owner** (`owner@campus.demo`) and click **Approve Refund**.
  5. Switch back to **Customer** and open **Payment Ledger** to show both the original `payment` (`+₹...`) and `refund` (`-₹...`) entries preserved in `payment_ledger`.

### 7:00 – 8:15 | 7. Google Gemini AI Integration & Rate Limiting
- **Screen:** **My Orders** -> right-hand **AI Order Analyst** panel (and briefly **AI Suggestions** tab).
- **Actions & Narration:**
  1. Click **Generate Order Summary** and **Generate Personalized Insights**.
  2. Explain security & accuracy: *"All totals, gross vs. net spending after refunds, and top dishes are calculated in Python first. Personal data like emails, addresses, and passwords are stripped before calling Gemini, untrusted dish strings are isolated in a JSON block, and every request is logged to `ai_request_logs` in PostgreSQL to enforce 10 requests per hour per customer (returning HTTP 429 with `Retry-After` on the 11th)."*

### 8:15 – 9:15 | 8. Database, Swagger Docs, GitHub, Live Deployment & Limitations
- **Screen:** Swagger UI (`https://campus-bite-l1nk.onrender.com/docs`), Supabase Table Editor, GitHub repo (`https://github.com/mishramankitha-mani/Campus-Bite`).
- **Narration:**
  1. Scroll through Swagger UI (`/docs`) showing all 32 endpoints, `/health` (`database: connected`, `postgresql`), and Pydantic schemas.
  2. Briefly show the 10 normalized tables in Supabase (`users`, `restaurants`, `menu_items`, `orders`, `order_items`, `reviews`, `payment_ledger`, `admin_reminder_log`, `refresh_tokens`, `ai_request_logs`).
  3. Show GitHub repository (`main` branch with `backend/`, `src/`, `docs/`, `render.yaml`, `vercel.json`).
  4. Conclude honestly with known limitations: *"Payments are simulated via `payment_ledger` rather than a live gateway, `localStorage` is used for classroom MVP session persistence, and Render's free tier has a brief cold-start delay after inactivity. Thank you for watching!"*
