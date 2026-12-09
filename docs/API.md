# API reference

All JSON endpoints use `/api`. Successful responses are wrapped in `{ "data": ... }`; errors return `{ "error": "..." }`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Create READER/AUTHOR account |
| `POST` | `/api/auth/login` | Public | Create authenticated session |
| `POST` | `/api/auth/logout` | Signed in | Invalidate session |
| `GET` | `/api/users/me` | Signed in | Current account |
| `PUT` | `/api/users/me` | Signed in | Update display name |
| `GET` | `/api/products` | Public | Published catalogue; filters: type, category, search |
| `GET` | `/api/products/{id}` | Public | Product detail and aggregate rating |
| `GET` | `/api/categories` | Public | Categories |
| `GET` | `/api/library` | Signed in | Free and purchased e-books |
| `GET` | `/api/products/{id}/download` | Signed in | Verify e-book entitlement and return file key |
| `GET` | `/api/products/{id}/reviews` | Public | Product reviews |
| `POST` | `/api/products/{id}/reviews` | Signed in | Create one review per user/product |
| `PUT` | `/api/reviews/{id}` | Owner | Edit own review |
| `DELETE` | `/api/reviews/{id}` | Owner | Delete own review |
| `GET` | `/api/admin/reviews` | ADMIN | Moderate reviews |
| `DELETE` | `/api/admin/reviews/{id}` | ADMIN | Remove review |
| `GET` | `/api/cart` | READER/AUTHOR | Read current cart |
| `POST` | `/api/cart/items` | READER/AUTHOR | Add product |
| `PUT` | `/api/cart/items/{id}` | Cart owner | Update quantity |
| `DELETE` | `/api/cart/items/{id}` | Cart owner | Remove item |
| `POST` | `/api/orders` | READER/AUTHOR | Simulated checkout via sp_Checkout |
| `GET` | `/api/orders` | Signed in | Current user's orders |
| `GET` | `/api/orders/{id}` | Order owner | Order details |
| `POST` | `/api/author/submissions` | AUTHOR | Submit PRINT manuscript |
| `GET` | `/api/author/submissions` | AUTHOR | List own submissions |
| `GET` | `/api/author/submissions/{id}` | AUTHOR | View own submission |
| `PUT` | `/api/author/submissions/{id}` | AUTHOR | Edit pending submission |
| `GET` | `/api/author/earnings` | AUTHOR | Current royalty balance |
| `GET` | `/api/author/earnings/history` | AUTHOR | Royalty history |
| `GET` | `/api/admin/submissions?status=PENDING` | ADMIN | List submissions by product status |
| `PUT` | `/api/admin/submissions/{id}/approve` | ADMIN | Approve submission; add print details |
| `PUT` | `/api/admin/submissions/{id}/reject` | ADMIN | Reject with reason |
| `POST` | `/api/admin/products` | ADMIN | Create admin-managed product |
| `PUT` | `/api/admin/products/{id}` | ADMIN | Update product metadata |
| `DELETE` | `/api/admin/products/{id}` | ADMIN | Deactivate product |
| `POST` | `/api/admin/categories` | ADMIN | Create category |
| `GET` | `/api/admin/users` | ADMIN | List users |
| `PUT` | `/api/admin/users/{id}/role` | ADMIN | Change role |
| `GET` | `/api/admin/print-orders` | ADMIN | List POD orders |
| `PUT` | `/api/admin/print-orders/{id}/status` | ADMIN | Update POD status via sp_UpdatePrintOrderStatus |
| `GET` | `/api/admin/orders` | ADMIN | List all orders |
| `GET` | `/api/admin/stats` | ADMIN | Dashboard counts and gross sales |
| `POST` | `/api/files` | Signed in | Upload manuscript PDF/DOC/DOCX |

The spreadsheet lists 42 endpoints. `/api/files` is an additional upload helper required by the web form, bringing the implementation to 43 routes.


## Customer order history and delivery status

- `GET /api/orders` — returns only the signed-in account's orders and their line items, including print status, carrier, tracking number, shipped date and delivered date. Both READER and AUTHOR accounts can use this route.
- `GET /api/orders/{id}` — returns order details only when the order belongs to the signed-in account.
- `PUT /api/admin/print-orders/{id}/status` — ADMIN only; accepts `{ "status": "QUEUED_FOR_PRINT|PRINTING|SHIPPED|DELIVERED", "carrier": "...", "trackingNumber": "..." }`.

Delivery status is manually maintained by Bibliotheia administrators. Live carrier scans or carrier tracking-page integration are not included. Run `database/05_order_delivery_tracking.sql` against an existing database after the earlier image migration.

## Search

- The public product catalogue supports product search through `/api/products?search=...`.
- Admin overview searches across the admin datasets; each admin list also supports in-page filtering for products, categories, users, orders, print orders, reviews and submissions.
- Signed-in readers and authors can search their own order history; authors can search their submissions and royalty history.


## Search, customer orders, delivery and inventory

The frontend provides section-level search on the admin lists (products, inventory, categories, users, orders, print orders, reviews, submissions), a cross-section admin search, public product search, product-review search, customer order search, and author submission/royalty search. These are live records loaded from the corresponding API endpoints and filtered within the rendered dashboard.

Customer order endpoints (available to signed-in READER and AUTHOR accounts):
- `GET /api/orders` — current user's order history with purchased items and fulfilment data.
- `GET /api/orders/{id}` — one of the current user's orders; server-side ownership is enforced.

Admin inventory endpoints:
- `GET /api/admin/inventory` — PRINT and MERCH catalogue stock, low-stock threshold and stock state.
- `PUT /api/admin/products/{id}/stock` — set the physical product's available quantity and alert threshold. Body: `{"stockQuantity": 12, "lowStockThreshold": 5}`.
- `GET /api/admin/inventory/movements` — stock adjustment and sales ledger.

Inventory rules:
- PRINT and MERCH products use tracked integer stock. Existing physical products start as `NULL` (not yet configured) after migration; an administrator must enter the real count before checkout is allowed. This avoids inventing inventory.
- EBOOK products are digital and are not stock-controlled.
- Successful checkout validates stock under SQL Server update/hold locks, then decrements inventory and records `SALE` movements in the same transaction. Failed checkout rolls back.
- Add-to-cart and quantity updates validate the current stock; checkout is the final authority.
- The admin dashboard shows low-stock, out-of-stock and not-configured counts.
- Customer delivery status is manually maintained by administrators on the print-order screen. Carrier and tracking number are stored; no live courier API is integrated.

- `PUT /api/admin/orders/{id}/cancel` — cancel an unshipped order; the SQL procedure restores physical stock and reverses its recorded royalty accrual in the same transaction. Orders with shipped/delivered physical items cannot be cancelled.
