# Campus Byte — REST API Contract

**Base URL (Local FastAPI):** `http://localhost:8000`  
**Interactive Docs:** `GET /docs` (Swagger UI) & `GET /redoc`  
**Authentication:** Bearer JWT (`HS256`, 30m access token, 7d refresh token with rotation)  
**Standard Error Payload:** `{ "detail": "<message>" }`  
**Standard Pagination Payload:** `{ "items": [...], "page": 1, "limit": 10, "total": N }`

---

## 1. System Endpoints

| Method | Path | Role | Request | Response | Status Codes | Error Cases | Frontend Caller | Test Result |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | None | `{ service, version, status, docs, health }` | `200` | None | N/A | Passed (Pytest & Uvicorn probe) |
| `GET` | `/health` | Public | None | `{ status, database, database_backend, ai_configured, gemini_model, rate_limit_per_hour, timestamp_utc }` | `200`, `503` | `503` if `SELECT 1` fails | N/A | Passed (Pytest & Uvicorn probe) |
| `GET` | `/docs` | Public | None | Swagger UI HTML | `200` | None | N/A | Passed (`swagger_ui=True`) |
| `GET` | `/redoc` | Public | None | ReDoc HTML | `200` | None | N/A | Passed (`200 OK`) |

---

## 2. Authentication Endpoints (`/auth`)

| Method | Path | Role | Request Schema | Response Schema | Validation Rules | Status Codes | Error Cases | Frontend Caller | Test Result |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | `RegisterRequest { full_name, email, password }` | `TokenResponse { access_token, refresh_token, token_type, expires_in, user }` | `full_name` >= 2, valid `EmailStr`, `password` >= 8; forces `role="customer"` | `201`, `409`, `422` | `409` duplicate email; `422` validation | `AuthModal.tsx` (`handleSubmit`) | Passed (Pytest) |
| `POST` | `/auth/login` | Public | `LoginRequest { email, password }` | `TokenResponse` | Valid `EmailStr`, non-empty password | `200`, `401`, `422` | `401` bad credentials | `AuthModal.tsx`, `App.tsx` | Passed (Pytest & Uvicorn probe) |
| `POST` | `/auth/refresh` | Public (Refresh JWT) | `RefreshRequest { refresh_token }` | `TokenResponse` (rotated) | Valid `refresh` JWT, not revoked, not expired | `200`, `401`, `422` | `401` revoked/expired/access token | `src/lib/api.ts` (`refreshAccessToken`) | Passed (Pytest) |
| `POST` | `/auth/logout` | Any Authenticated | `LogoutRequest { refresh_token? }` | `{ message }` | Valid Bearer access token | `200`, `401` | `401` missing/invalid Bearer | `App.tsx` (`handleLogout`) | Passed (Pytest) |
| `GET` | `/auth/me` | Any Authenticated | None | `UserResponse` | Valid Bearer access token | `200`, `401` | `401` invalid/expired token | `src/lib/api.ts` (`getCurrentUser`) | Passed (Uvicorn probe) |

---

## 3. Restaurants & Menu Endpoints

| Method | Path | Role | Request / Query | Response Schema | Validation Rules | Status Codes | Error Cases | Frontend Caller | Test Result |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/restaurants` | Public | `?search=&is_open=&page=1&limit=10` | `PaginatedResponse[RestaurantResponse]` (includes `average_rating`, `review_count`, `dish_count`) | `page >= 1`, `1 <= limit <= 100` | `200`, `422` | `422` invalid query | `StorefrontView.tsx`, `OperationsDashboard.tsx` | Passed (Pytest & Uvicorn probe) |
| `GET` | `/restaurants/{id}` | Public | Path `id` | `RestaurantResponse` | Integer ID | `200`, `404` | `404` not found | `StorefrontView.tsx` | Verified in OpenAPI; route probe pending |
| `PATCH` | `/restaurants/{id}` | `owner` (own only) | `RestaurantUpdate { name?, description?, address?, contact_number?, image_url?, is_open? }` | `RestaurantResponse` | `restaurant.owner_id == owner.id` | `200`, `401`, `403`, `404`, `422` | `403` non-owner or wrong owner | `OperationsDashboard.tsx` (`handleToggleRestaurantOpen`, `handleSaveRestaurantInfo`) | Verified in OpenAPI; negative test in Stage 4 |
| `GET` | `/restaurants/{id}/menu` | Public | `?search=&available_only=false&page=1&limit=25` | `PaginatedResponse[MenuItemResponse]` | Excludes `is_deleted=True` | `200`, `404`, `422` | `404` restaurant missing | `StorefrontView.tsx`, `OperationsDashboard.tsx` | Passed (Pytest & Uvicorn probe) |
| `POST` | `/menu-items` | `owner` (own only) | `MenuItemCreate { restaurant_id?, name, description, price, image_url?, is_available }` | `MenuItemResponse` | `price > 0`, `name >= 2`, restaurant owned by caller | `201`, `401`, `403`, `422` | `403` unowned restaurant | `OperationsDashboard.tsx` (`handleAddMenuItem`) | Verified in OpenAPI; route test in Stage 4 |
| `PATCH` | `/menu-items/{id}` | `owner` (own only) | `MenuItemUpdate { name?, description?, price?, image_url?, is_available? }` | `MenuItemResponse` | `price > 0`, non-deleted, owned by caller | `200`, `401`, `403`, `404`, `422` | `403` wrong owner, `404` missing | `OperationsDashboard.tsx` (`handleSaveMenuItemEdit`) | Verified in OpenAPI; route test in Stage 4 |
| `PATCH` | `/menu-items/{id}/availability` | `owner` (own only) | `MenuItemAvailabilityUpdate { is_available }` | `MenuItemResponse` | Boolean `is_available`, owned by caller | `200`, `401`, `403`, `404` | `403` wrong owner, `404` missing | `OperationsDashboard.tsx` (`handleToggleAvailability`) | Verified in OpenAPI; route test in Stage 4 |
| `DELETE` | `/menu-items/{id}` | `owner` (own only) | Path `id` | `{ message, id }` | Sets `is_deleted=True, is_available=False` | `200`, `401`, `403`, `404` | `403` wrong owner, `404` missing | `OperationsDashboard.tsx` (`handleSoftDeleteDish`) | Verified in OpenAPI; route test in Stage 4 |

---

## 4. Customer Order Endpoints (`/orders`)

| Method | Path | Role | Request Schema | Response Schema | Validation Rules | Status Codes | Error Cases | Frontend Caller | Test Result |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/orders` | `customer` | `OrderCreateRequest { restaurant_id, delivery_address, items: [{menu_item_id, quantity}] }` | `OrderResponse` (enriched) | Open restaurant, non-empty cart, items belong to same restaurant & available, `1 <= qty <= 50`, DB price calculation | `201`, `400`, `401`, `403`, `404`, `422` | `400` closed/unavailable/mixed restaurant | `StorefrontView.tsx` (`handleCheckout`) | Passed (Pytest) |
| `GET` | `/orders/my` | `customer` | `?status=&page=1&limit=10` | `PaginatedResponse[OrderResponse]` | Strictly `customer_id == current_user.id` | `200`, `401`, `403` | `401`/`403` | `CustomerDashboard.tsx` (`loadOrders`) | Passed (Pytest & Uvicorn probe) |
| `GET` | `/orders/{id}` | `customer` / `owner` / `delivery` (scoped) | Path `id` | `OrderResponse` | Caller must be order customer, restaurant owner, or assigned partner | `200`, `401`, `403`, `404` | `403` unrelated user | Available for detail views | Verified in OpenAPI; IDOR tests in Stage 4 |
| `PATCH` | `/orders/{id}/address` | `customer` (owner of order) | `OrderAddressUpdate { delivery_address }` | `OrderResponse` | Allowed **only** when `status == 'placed'`; `len >= 5` | `200`, `400`, `401`, `403`, `404`, `422` | `400` status != `placed`, `403` wrong customer | `CustomerDashboard.tsx` (`handleSaveAddress`) | Passed (Pytest) |
| `POST` | `/orders/{id}/cancel` | `customer` (owner of order) | Path `id` | `OrderResponse` | Allowed **only** when `status == 'placed'`; creates simulated refund | `200`, `400`, `401`, `403`, `404`, `409` | `400` status != `placed`, `409` duplicate refund | `CustomerDashboard.tsx` (`handleCancelOrder`) | Passed (Pytest) |

---

## 5. Restaurant Owner & Delivery Endpoints

| Method | Path | Role | Request / Query | Response Schema | Validation Rules | Status Codes | Error Cases | Frontend Caller | Test Result |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/owner/orders` | `owner` | `?status=&restaurant_id=&page=1&limit=10` | `PaginatedResponse[OrderResponse]` | Scoped to owner's restaurants | `200`, `401`, `403` | `403` unowned `restaurant_id` | `OperationsDashboard.tsx` (`loadOwnerData`) | Passed (Uvicorn probe) |
| `GET` | `/owner/stats` | `owner` | `?restaurant_id=` | `OwnerStatsResponse` | Computes real counts & ledger gross/refunded/net revenue | `200`, `401`, `403`, `404` | `403` unowned `restaurant_id` | `OperationsDashboard.tsx` (`loadOwnerData`) | Passed (Uvicorn probe) |
| `GET` | `/owner/reminders` | `owner` | `?status=open\|resolved\|all` | `List[ReminderResponse]` | Scoped to owner's restaurants | `200`, `401`, `403` | `403` non-owner | `OperationsDashboard.tsx` (`loadOwnerData`) | Passed (Uvicorn probe) |
| `PATCH` | `/orders/{id}/status` | `owner` (own only) | `OrderStatusUpdate { status }` | `OrderResponse` | Centralized `OWNER_TRANSITIONS` (`placed->accepted->preparing->ready` or `cancelled` before `out_for_delivery`) | `200`, `400`, `401`, `403`, `404` | `400` invalid transition, `403` wrong owner | `OperationsDashboard.tsx` (`handleOwnerTransition`) | Passed (Pytest) |
| `POST` | `/orders/{id}/assign` | `owner` (own only) | `AssignDeliveryRequest { delivery_partner_id }` | `OrderResponse` | Order must be `'ready'`; partner must have `role == 'delivery'` | `200`, `400`, `401`, `403`, `404` | `400` not `ready`, `404` partner missing | `OperationsDashboard.tsx` (`handleAssignPartner`) | Passed (Pytest) |
| `GET` | `/delivery/partners` | `owner` | None | `List[UserResponse]` | Users with `role == 'delivery'` | `200`, `401`, `403` | `403` non-owner | `OperationsDashboard.tsx` (`loadOwnerData`) | Passed (Uvicorn probe) |
| `GET` | `/delivery/orders` | `delivery` | `?status=&page=1&limit=10` | `PaginatedResponse[OrderResponse]` | Strictly `delivery_partner_id == partner.id` | `200`, `401`, `403` | `403` non-delivery | `OperationsDashboard.tsx` (`loadDeliveryData`) | Passed (Uvicorn probe) |
| `PATCH` | `/delivery/orders/{id}/status` | `delivery` (assigned only) | `OrderStatusUpdate { status }` | `OrderResponse` | Centralized `DELIVERY_TRANSITIONS` (`assigned->out_for_delivery->delivered`) | `200`, `400`, `401`, `403`, `404` | `403` unassigned partner, `400` invalid transition | `OperationsDashboard.tsx` (`handleDeliveryTransition`) | Passed (Pytest) |

---

## 6. Reviews, Refunds & Payment Ledger Endpoints

| Method | Path | Role | Request Schema | Response Schema | Validation Rules | Status Codes | Error Cases | Frontend Caller | Test Result |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/orders/{id}/review` | `customer` (order owner) | `ReviewCreateRequest { rating, comment }` | `ReviewResponse` | `status == 'delivered'`, `1 <= rating <= 5`, 1 review per `(order_id, customer_id)` | `201`, `400`, `401`, `403`, `404`, `409` | `400` not delivered, `409` duplicate | `CustomerDashboard.tsx` (`handleSubmitReview`) | Passed (Pytest) |
| `GET` | `/restaurants/{id}/reviews` | Public | `?page=1&limit=10` | `PaginatedResponse[ReviewResponse]` | Restaurant must exist | `200`, `404` | `404` missing restaurant | `StorefrontView.tsx` | Verified in OpenAPI; route probe in Stage 4 |
| `POST` | `/orders/{id}/return` | `customer` (order owner) | `RefundRequestCreate { reason }` | `OrderResponse` | `status == 'delivered'`, `return_status == 'none'`, `len(reason) >= 5` | `200`, `400`, `401`, `403`, `404`, `409` | `400` not delivered, `409` already requested | `CustomerDashboard.tsx` (`handleSubmitRefund`) | Passed (Pytest) |
| `PATCH` | `/orders/{id}/return` | `owner` (own only) | `RefundDecisionUpdate { decision: 'approved' \| 'rejected' }` | `OrderResponse` | `return_status == 'requested'`; creates ledger refund if `approved` | `200`, `400`, `401`, `403`, `404`, `409` | `400` not requested, `409` duplicate refund | `OperationsDashboard.tsx` (`handleRefundDecision`) | Passed (Pytest) |
| `GET` | `/orders/{id}/payments` | `customer` / `owner` (scoped) | Path `id` | `List[PaymentLedgerResponse]` | Customer or restaurant owner only | `200`, `401`, `403`, `404` | `403` unauthorized | `CustomerDashboard.tsx` (`handleOpenLedger`) | Passed (Pytest) |

---

## 7. Google Gemini AI Endpoints (`/ai`)

| Method | Path | Role | Request Schema | Response Schema | Validation Rules | Status Codes | Error Cases | Frontend Caller | Test Result |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/ai/orders` | `customer` | `AIOrderAnalysisRequest { type: 'summary' \| 'insights' }` | `AIOrderAnalysisResponse { type, orders_analyzed, remaining_quota, metrics, response }` | DB-backed 10 req/hr per customer (`AI_REQUEST_PER_HOUR`); PII stripped; latest 5 orders | `200`, `401`, `403`, `429`, `503` | `429` + `Retry-After` on 11th request; `503` if Gemini fails/unconfigured | `CustomerDashboard.tsx` (`runGeminiAnalysis`) | Passed (Pytest with mocked Gemini + real DB 429 check) |
| `POST` | `/ai/recommend` | Public / Optional `Bearer` | `AIRecommendRequest { craving, dietary, max_budget_inr? }` | `AIRecommendResponse` | `3 <= len(craving) <= 260`; hourly rate limit (DB for auth users, IP bucket for guests) | `200`, `400`, `422`, `429`, `503` | `400` no matching dishes, `429` rate limit, `503` Gemini unavailable | `AIConciergeView.tsx` (`runRecommendation`) | Hardened in Stage 2; test coverage in Stage 4 |
