# Architecture

## Processes
| Process | Purpose |
| --- | --- |
| Next.js app | UI (App Router) and REST API under `/api/v1` |
| Realtime (`services/realtime`) | Persistent Socket.IO server. Receives events from the app over an authenticated internal HTTP endpoint |
| PostgreSQL | Single source of truth |

## Layers
`app/api/v1/[...path]` -> `server/router` (auth, permission, CSRF origin check, rate limit, zod validation,
error envelope) -> `modules/<name>/routes.ts` -> `modules/<name>/service.ts` (transactions, business rules)
-> `database/models` (Sequelize) / SQL for analytics.

Pure business rules live in `lib/pricing.ts` and `lib/status.ts` so they can be unit tested.

Events are published only after the transaction has committed. Events carry identifiers only; clients
refetch through the authorised API, which also resynchronises state after a reconnect. When the socket is
down, clients poll.

## Money and quantities
All money is integer paise. Tax rates are basis points. Stock is `NUMERIC(14,3)` in the ingredient's base
unit and is changed with SQL arithmetic.

## Database relationships
- `cafes` 1-1 `cafe_settings`; 1-n `business_hours`, `holidays`, `users`, `categories`, `menu_items`, `cafe_tables`
- `roles` n-n `permissions` (`role_permissions`); `users` n-n `permissions` (`user_permissions`, grant or revoke)
- `categories` 1-n `menu_items` 1-n `menu_item_images | menu_item_variants | menu_item_ingredients`
- `menu_items` n-n `addon_groups` 1-n `addons`; `menu_items` n-n `allergens`
- `recipe_items` link a menu item, variant or add-on to `ingredients`
- `cafe_tables` 1-n `table_sessions` (at most one not closed, enforced by a partial unique index)
- `table_sessions` 1-n `customer_sessions`, `orders`, `service_requests`, `invoices`
- `orders` 1-n `order_items` 1-n `order_item_addons`; status history tables for both
- `invoices` 1-n `invoice_items`, `payments` (at most one open payment per invoice) 1-n `refunds`
- `payments` 1-n `payment_allocations`
- `ingredients` 1-n `stock_batches`, `stock_reservations`, `inventory_movements`

## Routes
| Path | Audience |
| --- | --- |
| `/menu/table/{token}` | Guest ordering (menu, item, cart, orders, call staff, bill, feedback) |
| `/invoice/{shareToken}` | Scoped invoice view |
| `/auth/login` | Internal users |
| `/admin/*` | Owner and Manager |
| `/kitchen` | Kitchen |
| `/staff` | Staff |
| `/demo` | Development/demo environments only |

## Roles and permissions
Permission keys are defined in `constants/permissions.ts`. Owner has all. Manager, Kitchen and Staff get
role defaults; the owner can revoke or grant per user within the set allowed for that role. `staff.manage`
is never grantable, which prevents privilege escalation. Every check is made on the server.

## State machines
**Order item:** `placed -> accepted -> preparing -> ready -> served -> completed`;
`placed -> rejected`; `placed|accepted|preparing|ready -> cancelled`.

**Order (derived from items):** all rejected -> `rejected`; all cancelled -> `cancelled`; otherwise from
the live items: all completed -> `completed` (`partially_cancelled` if some were cancelled), all
served -> `served`, all ready or served -> `ready`, any ready/served -> `partially_ready`, any preparing ->
`preparing`, all accepted -> `accepted`, else `placed`.

**Table session:** `active -> checkout_requested -> payment_pending -> paid -> cleaning -> closed`.
Reopen to `active` is allowed from `checkout_requested` or `payment_pending` while nothing has been paid.

**Table:** `available -> occupied -> payment_pending -> occupied (paid) -> cleaning -> available`,
plus `maintenance`.

**Stock per order item:** reserve on accept, consume on preparing, release on cancel before preparing,
record wastage on cancel after preparing.

## Guest security
The QR holds a random table token. A scan creates a short-lived guest session (httpOnly cookie, only its
hash stored). A static QR does not prove presence, so the owner can require **staff activation**: staff
open the table and give the guests a 4-digit code. Closing a table session revokes every guest session for
that table.

## Design system
- Customer: cream `#FAF7F2`, espresso text, primary `#263A29`, secondary `#6B4226`, accent `#C58B57`;
  Fraunces for headings, Inter for text; 14-20px radii, soft shadows; mobile-first.
- Internal: neutral surfaces, light/dark, collapsible sidebar, dense tables.
- Kitchen: always dark, high contrast, large type; status shown by label and icon as well as colour.
- Motion is short and disabled under `prefers-reduced-motion`.
