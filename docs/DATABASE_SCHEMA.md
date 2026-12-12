# Campus Byte — Database Schema & Entity-Relationship Architecture

**Database Engine (Target Production):** PostgreSQL (hosted on Supabase)  
**ORM:** SQLAlchemy 2.0+ (`backend/app/models/models.py`)  
**Local Testing Engine:** SQLite (`test_campus_byte.db` in pytest / `campus_byte.db` temporary local fallback when `DATABASE_URL` is unset)

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ restaurants : "owns (owner_id)"
    users ||--o{ orders : "places (customer_id)"
    users ||--o{ orders : "delivers (delivery_partner_id)"
    users ||--o{ reviews : "writes (customer_id)"
    users ||--o{ refresh_tokens : "holds (user_id)"
    users ||--o{ ai_request_logs : "consumes_quota (user_id)"

    restaurants ||--o{ menu_items : "offers (restaurant_id)"
    restaurants ||--o{ orders : "receives (restaurant_id)"
    restaurants ||--o{ reviews : "receives (restaurant_id)"
    restaurants ||--o{ admin_reminder_log : "tracks (restaurant_id)"

    orders ||--|{ order_items : "contains (order_id)"
    menu_items ||--o{ order_items : "referenced_by (menu_item_id)"
    orders ||--o| reviews : "reviewed_by (order_id)"
    orders ||--o{ payment_ledger : "recorded_in (order_id)"
    orders ||--o{ admin_reminder_log : "triggers (order_id)"

    users {
        int id PK
        string full_name
        string email UK
        string hashed_password
        string role
        int restaurant_id
        string profile_image_url
        datetime created_at
        datetime updated_at
    }

    restaurants {
        int id PK
        int owner_id FK
        string name
        text description
        string address
        string contact_number
        string image_url
        bool is_open
        datetime created_at
        datetime updated_at
    }

    menu_items {
        int id PK
        int restaurant_id FK
        string name
        text description
        numeric price
        string image_url
        bool is_available
        bool is_deleted
        datetime created_at
        datetime updated_at
    }

    orders {
        int id PK
        int customer_id FK
        int restaurant_id FK
        int delivery_partner_id FK
        string delivery_address
        string status
        numeric subtotal
        string payment_status
        string return_status
        text return_reason
        datetime created_at
        datetime updated_at
    }

    order_items {
        int id PK
        int order_id FK
        int menu_item_id FK
        string item_name
        int quantity
        numeric unit_price
        numeric line_total
    }

    reviews {
        int id PK
        int order_id FK
        int customer_id FK
        int restaurant_id FK
        int rating
        text comment
        datetime created_at
    }

    payment_ledger {
        int id PK
        int order_id FK
        string transaction_type
        numeric amount
        string transaction_status
        string transaction_reference UK
        datetime created_at
    }

    admin_reminder_log {
        int id PK
        int restaurant_id FK
        int order_id FK
        string reminder_type
        string message
        string status
        datetime created_at
        datetime resolved_at
    }

    refresh_tokens {
        int id PK
        int user_id FK
        string token_hash UK
        string jti UK
        bool is_revoked
        datetime expires_at
        datetime created_at
    }

    ai_request_logs {
        int id PK
        int user_id FK
        string request_type
        datetime created_at
    }
```

---

## 2. Core Tables (8 Mandatory Tables)

### 1. `users`
- **Purpose:** Stores Customers, Restaurant Owners, and Delivery Partners.
- **Columns:** `id` (PK), `full_name` (VARCHAR 120), `email` (VARCHAR 255, UNIQUE, INDEX), `hashed_password` (VARCHAR 255, Bcrypt), `role` (VARCHAR 32, INDEX), `restaurant_id` (INTEGER nullable, INDEX), `profile_image_url` (VARCHAR 500 nullable), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ).
- **Constraints:** `ck_users_valid_role`: `role IN ('customer', 'owner', 'delivery')`.

### 2. `restaurants`
- **Purpose:** Stores campus food outlets managed by owners.
- **Columns:** `id` (PK), `owner_id` (FK -> `users.id` `ON DELETE RESTRICT`, INDEX), `name` (VARCHAR 150, INDEX), `description` (TEXT), `address` (VARCHAR 300), `contact_number` (VARCHAR 30), `image_url` (VARCHAR 500 nullable), `is_open` (BOOLEAN default `True`, INDEX), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ).

### 3. `menu_items`
- **Purpose:** Stores dishes offered per restaurant; supports soft deletion (`is_deleted`) so past orders stay intact.
- **Columns:** `id` (PK), `restaurant_id` (FK -> `restaurants.id` `ON DELETE CASCADE`, INDEX), `name` (VARCHAR 150, INDEX), `description` (TEXT), `price` (`Numeric(10, 2)`), `image_url` (VARCHAR 500 nullable), `is_available` (BOOLEAN, INDEX), `is_deleted` (BOOLEAN, INDEX), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ).
- **Constraints:** `ck_menu_items_positive_price`: `price > 0`.

### 4. `orders`
- **Purpose:** Tracks the complete order lifecycle, delivery assignment, payment state, and refund workflow.
- **Columns:** `id` (PK), `customer_id` (FK -> `users.id` `RESTRICT`), `restaurant_id` (FK -> `restaurants.id` `RESTRICT`), `delivery_partner_id` (FK -> `users.id` `SET NULL`, nullable), `delivery_address` (VARCHAR 350), `status` (VARCHAR 32), `subtotal` (`Numeric(10, 2)`), `payment_status` (VARCHAR 32), `return_status` (VARCHAR 32), `return_reason` (TEXT nullable), `created_at` (TIMESTAMPTZ), `updated_at` (TIMESTAMPTZ).
- **Constraints & Indexes:**
  - `ck_orders_non_negative_subtotal`: `subtotal >= 0`
  - `ck_orders_valid_status`: `status IN ('placed','accepted','preparing','ready','assigned','out_for_delivery','delivered','cancelled')`
  - `ck_orders_valid_payment_status`: `payment_status IN ('pending','paid','refunded','failed')`
  - `ck_orders_valid_return_status`: `return_status IN ('none','requested','approved','rejected')`
  - Composite indexes: `ix_orders_customer_created (customer_id, created_at)`, `ix_orders_restaurant_status (restaurant_id, status)`.

### 5. `order_items`
- **Purpose:** Stores immutable historical dish name and INR price snapshots at checkout time.
- **Columns:** `id` (PK), `order_id` (FK -> `orders.id` `CASCADE`), `menu_item_id` (FK -> `menu_items.id` `SET NULL`, nullable), `item_name` (VARCHAR 150), `quantity` (INTEGER), `unit_price` (`Numeric(10, 2)`), `line_total` (`Numeric(10, 2)`).
- **Constraints:** `quantity > 0`, `unit_price >= 0`, `line_total >= 0`.

### 6. `reviews`
- **Purpose:** Stores verified 1–5 star customer reviews for delivered orders.
- **Columns:** `id` (PK), `order_id` (FK -> `orders.id` `CASCADE`), `customer_id` (FK -> `users.id` `CASCADE`), `restaurant_id` (FK -> `restaurants.id` `CASCADE`), `rating` (INTEGER), `comment` (TEXT), `created_at` (TIMESTAMPTZ).
- **Constraints:** `ck_reviews_rating_range` (`rating >= 1 AND rating <= 5`), `uq_reviews_order_customer` (`UNIQUE(order_id, customer_id)`).

### 7. `payment_ledger`
- **Purpose:** Append-only simulated payment & refund ledger preserving financial history.
- **Columns:** `id` (PK), `order_id` (FK -> `orders.id` `CASCADE`), `transaction_type` (`payment` | `refund`), `amount` (`Numeric(10, 2)`), `transaction_status` (`success`), `transaction_reference` (VARCHAR 120, UNIQUE), `created_at` (TIMESTAMPTZ).
- **Constraints:** `transaction_type IN ('payment', 'refund')`, `amount >= 0`.

### 8. `admin_reminder_log`
- **Purpose:** Operational alerts for restaurant owners (`pending_order`, `pending_refund`) automatically resolved on state progression or refund decision.
- **Columns:** `id` (PK), `restaurant_id` (FK -> `restaurants.id` `CASCADE`), `order_id` (FK -> `orders.id` `CASCADE`), `reminder_type` (VARCHAR 64), `message` (VARCHAR 400), `status` (`open` | `resolved`, INDEX), `created_at` (TIMESTAMPTZ), `resolved_at` (TIMESTAMPTZ nullable).

---

## 3. Supporting Security & Rate-Limiting Tables

### 9. `refresh_tokens`
- Stores SHA-256 hashes of issued JWT refresh tokens (`token_hash`, `jti`, `is_revoked`, `expires_at`) for server-side token rotation and logout revocation.

### 10. `ai_request_logs`
- Stores timestamped per-user AI usage (`user_id`, `request_type`, `created_at`) indexed on `(user_id, created_at)` for persistent 10 requests/hour enforcement across restarts and workers.

---

## 4. Non-Destructive Initialization & Supabase Connection Notes

- `backend/app/main.py` calls `Base.metadata.create_all(bind=engine)` and `seed_database(db)` inside the FastAPI `lifespan` handler. It **never** calls `drop_all()` in production code.
- `backend/app/core/config.py` normalizes `postgres://` and `postgresql://` to `postgresql+psycopg2://` and automatically appends `?sslmode=require` for Supabase hosts.
- If your Supabase database password contains special characters (`@`, `#`, `:`, `/`, `%`, `?`), URL-encode them (e.g., `@` -> `%40`, `#` -> `%23`) inside `DATABASE_URL`.
