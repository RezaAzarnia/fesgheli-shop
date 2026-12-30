# Database design

PostgreSQL. The full draft is [database/schema-draft.sql](database/schema-draft.sql): 64 tables for release 1.0, with keys, checks and indexes. [database/schema-future.sql](database/schema-future.sql) adds 5 more for later releases without touching existing rows.
Why each table exists, and what was merged from the earlier 60, is in [DATABASE_REVIEW_FA.md](DATABASE_REVIEW_FA.md).
Both files were loaded into an embedded PostgreSQL and 48 checks passed ([check-schema.mjs](database/check-schema.mjs)).
That check uses one connection, so it proves nothing about parallel use. For stock, orders and payments that is done on the real server by `apps/api/test/auth/{inventory,orders}.test.ts`, "at the same moment".

The first tables that became real migrations. Phase 1: `provinces`, `cities`, `store_settings`, `audit_logs`, `security_events`. Phase 2: `customers`, `customer_sessions`, `roles`, `role_permissions`, `staff_users`, `staff_sessions`. Jobs have their own schema `pgboss` ([migration](../apps/api/prisma/migrations/20261226000000_foundation/migration.sql)). Each later phase migrates its own part; `apps/api/prisma/schema.prisma` shows what exists. The rest is a draft.
Life of each kind of data and column rules: [DATA_LIFECYCLE_POLICY.md](DATA_LIFECYCLE_POLICY.md). Parallel requests: [CONCURRENCY_AND_IDEMPOTENCY.md](CONCURRENCY_AND_IDEMPOTENCY.md).

## 1. Conventions

| Topic | Rule |
|---|---|
| Money | `bigint` rials, suffix `_irr`. Never `float`. Prices must be whole tomans |
| Keys | UUID for entities, `bigint identity` for logs. Customers see `order_number` only |
| Time | `timestamptz`, UTC |
| Status | `text` + CHECK, easier to extend than enum types |
| Deletion | Products and staff are archived or suspended. Orders, payments and ledgers are never deleted |
| Editing conflicts | `version` columns; a stale update gets `409` |

## 2. Core ERD

```mermaid
erDiagram
  customers ||--o{ customer_sessions : has
  customers ||--o{ customer_addresses : has
  customers ||--o| carts : owns
  customers ||--o{ orders : places
  provinces ||--o{ cities : contains
  cities ||--o{ customer_addresses : locates
  categories ||--o{ categories : parent
  categories ||--o{ product_categories : groups
  products ||--o{ product_categories : in
  products ||--o{ collection_products : in
  collections ||--o{ collection_products : lists
  products ||--o{ product_filter_values : described_by
  filter_values ||--o{ product_filter_values : in
  size_guides ||--o{ products : fits
  collections ||--o{ promotions : discounted_by
  product_variants ||--o{ price_history : logs
  products ||--o{ product_media : shows
  media_assets ||--o{ product_media : used_by
  products ||--o{ product_variants : has
  colors ||--o{ product_variants : colours
  sizes ||--o{ product_variants : sizes
  product_variants ||--|| stock_levels : counted_by
  product_variants ||--o{ inventory_movements : moves
  carts ||--o{ cart_items : holds
  product_variants ||--o{ cart_items : chosen
  orders ||--|{ order_items : snapshots
  orders ||--o{ stock_reservations : holds
  orders ||--o{ order_status_history : logs
  orders ||--o{ payment_attempts : paid_by
  payment_attempts ||--o{ payment_events : receives
  payment_attempts ||--o{ refunds : refunded_by
  orders ||--o{ shipments : ships
  orders ||--o{ returns : returned_by
  returns ||--|{ return_items : contains
  returns ||--o{ refunds : triggers
  coupons ||--o{ coupon_redemptions : used_in
  orders ||--o| coupon_redemptions : applies
  order_items ||--o| reviews : reviewed_by
```

```mermaid
erDiagram
  staff_users ||--o{ staff_sessions : has
  roles ||--o{ staff_users : given
  roles ||--o{ role_permissions : grants
  staff_users ||--o{ audit_logs : acts
  staff_users ||--o{ data_jobs : starts
  content_entries ||--o{ content_versions : versions
  notification_templates ||--o{ notifications : renders
```

**As built in phase 4.** The diagram is the first plan. What stands today for orders: `carts`, `cart_items`, `customer_addresses` (with the province as text, the names of `provinces`, and the city as written by the customer), `shipping_methods`, `orders`, `order_items`, `stock_reservations`, `order_status_history`, `payment_attempts`. The last answer of the gateway is a column of the attempt, not a table `payment_events`. The tracking code is a column of the order, not a table `shipments`: one order is one parcel. `test_gateway_payments` belongs to the test gateway only. Refunds, returns and coupons come with phase 5.

## 3. Decisions worth reviewing

**Staff and customers are separate tables.** A customer account can never gain admin rights through a wrong flag, and the two have different login methods and session rules.

**Stock is two numbers plus a ledger.** `on_hand` is physical, `reserved` is promised; available is the difference. Every physical change adds an `inventory_movements` row. A nightly job checks that the ledger sum equals `on_hand` and that held reservations equal `reserved`.

| Event | on_hand | reserved | Ledger |
|---|---|---|---|
| Checkout | | +q | |
| Expiry or cancel before payment | | −q | |
| Payment verified | −q | −q | SALE −q |
| Cancel after payment, not shipped | +q | | RETURN +q |
| Return inspected, sellable | +q | | RETURN +q |

**One role per staff member.** Permission codes live in application code; `role_permissions` stores which role has which code. MFA recovery codes are hashes on `staff_users`.

**In-store sales share the same tables.** `orders.channel` is `ONLINE`, `IN_STORE` or `EXCHANGE`, and a payment may be `ONLINE`, `CARD_TERMINAL` or `CASH`. Stock is therefore shared from the first release, although the till screen comes in release 2.

**Profit needs the cost at the moment of sale.** `order_items.unit_cost_irr` and `price_history.cost_irr` exist from the first release because they cannot be rebuilt later. A line without a known cost is reported as unknown, never as zero.

**A festival is a promotion.** It takes a percentage off one collection between two dates. If several apply, the best one wins; they are not added together.

**The homepage is one versioned document.** A `HOME` entry holds an ordered list of sections. Publishing swaps the whole version, so customers never see half a change, and rollback is one step.

**Orders keep copies.** Product name, SKU, colour, size, price, address and shipping method are copied at purchase. Database triggers refuse later changes to the money and address fields or to order items.

**Return windows and reviews depend on real purchases.** A review needs an order item, one per item. The current invented reviews are not imported.

**A card number cannot be stored.** `masked_pan` refuses seven or more consecutive digits.

**Refunds need two people** above a configurable amount: the approver cannot be the requester. A shop with one manager needs a decision here (see the roadmap).

## 4. What enforces each rule

| Rule | Mechanism |
|---|---|
| Unique SKU; one variant per colour and size | UNIQUE |
| No oversell | Conditional update + `no_oversell` CHECK |
| Total equals its parts | `totals_add_up` CHECK |
| No duplicate order from a double click | UNIQUE `(customer_id, idempotency_key)` |
| One successful payment per order | Partial unique index |
| Bank reference used once | UNIQUE `(provider, provider_reference)` |
| Append-only audit, ledger, history | Triggers, plus no UPDATE/DELETE grant for the app role |
| Staff active only with a password; second factor only with its secret | CHECK |
| Sum of order items = order; sum of refunds ≤ payment | **Service transaction with row lock** (a CHECK cannot span rows), plus nightly verification |
| Coupon per-customer limit | Service transaction with a lock on the coupon row |
| Category tree has no cycles | Service check |

## 5. Search, indexes, growth

- `search_text` stores normalised Persian text (ی/ک variants, digits, half-spaces) and is searched with `LIKE`, without `pg_trgm`: [ADR 0013](adr/0013-persian-search.md), [module sheet](modules/shop-catalogue.md).
- Lists use keyset pagination on `(published_at, id)` and similar pairs. Admin tables may use page numbers.
- Every foreign key used in a list gets an index; Phase 1 verifies with `EXPLAIN` on 5,000 products and 100,000 orders of synthetic data.
- `audit_logs` and `security_events` can be partitioned by month later. Not needed at launch.

## 6. Roles and migrations

- `app_rw` for the API and worker (no DDL), `migrator` for deployments, `readonly` for reports. Admin access is not used by the application.
- Migrations are forward-only and reviewed. Destructive changes take two releases: add and copy, then remove.
- Backup: daily full plus continuous WAL archive, encrypted, in another location. **Proposed targets: lose at most 15 minutes of data, recover within 4 hours**, proven by a restore test.

## 7. Importing the current catalogue

1. Products, categories, colours and sizes from `front/src/data/*.ts`, prices × 10, status `DRAFT`.
2. Variants from colour × size. SKUs are generated, stock is **0** until counted: the current data has no real stock.
3. The 15 damaged photos are excluded. Demo customers, orders, reviews, ratings and sales counts are not imported.
4. Existing slugs are kept, so URLs do not change.
