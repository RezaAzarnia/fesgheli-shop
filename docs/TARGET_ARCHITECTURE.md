# Target architecture

Status: approved (D-01). Built: the API and worker base, identity and permissions. Not built: every shop module, the admin and `packages/`. Measured state: [ECOMMERCE_AUDIT_FA.md](ECOMMERCE_AUDIT_FA.md).

## 1. Shape

One API process type, one worker process type, two static frontends, one database. A modular monolith.

```mermaid
flowchart LR
  C[Customer browser] --> N[Nginx: TLS, headers, rate limits]
  A[Staff browser] --> N
  N -->|shop domain| SF[Storefront files]
  N -->|admin subdomain| AF[Admin files]
  N -->|/api| API[NestJS API]
  API --> PG[(PostgreSQL)]
  API --> R[(Redis)]
  API --> S3[(Private S3-compatible storage)]
  W[NestJS worker] --> PG
  W --> R
  W --> S3
  API --> PSP[Payment provider]
  W --> PSP
  W --> SMS[SMS provider]
  API --> NE[Neshan]
```

The worker is the same codebase with a different entry point. It handles SMS, reservation expiry, payment
re-checks, image processing and reports, so a slow provider never blocks a customer request.

## 2. Repository

```text
front/                  storefront: stays where it is, so history and tests survive
apps/api/               NestJS: src/main.ts (HTTP) and src/worker.ts
apps/admin/             admin application
packages/api-client/    generated from OpenAPI; used by both frontends
packages/shared/        money, digits, phone, Jalali formatting (pure functions, tested)
infra/                  compose files, Nginx, backup scripts
back/                   removed once the Neshan module matches it (Phase 4)
```

Each app keeps its own lock file for now; workspaces are reconsidered in Phase 5 ([ADR 0007](adr/0007-standalone-packages.md)). No Nx or Turborepo until build time justifies it.

## 3. Technology choices

Phase 1 pinned exact versions after a compatibility check. The reasons are in [adr/](adr/).

| Choice | Seen | Why | Alternative rejected |
|---|---|---|---|
| NestJS + TypeScript | 12.7 | Same language as the frontend; built-in modules, guards and validation suit 25 modules with permissions | Express/Fastify alone: we would rebuild that structure |
| PostgreSQL | 18.7 | Transactions, row locks, partial unique indexes and CHECKs carry the stock and payment guarantees | MongoDB: weaker fit for orders and stock |
| Prisma | 7.10 ([why not 8](adr/0002-prisma-7.md)) | Typed queries, reviewed SQL migrations | Drizzle or raw SQL. Prisma cannot express partial indexes, CHECKs or triggers: these live in raw SQL migrations |
| Redis with ioredis | Redis 8 in CI and production; Garnet 2.2 in development ([limits](adr/0003-garnet-in-development.md)) | Shared rate limits, OTP storage with expiry | In-memory limits: fail with two processes |
| Jobs: pg-boss | 12.43 ([why](adr/0004-background-jobs.md)) | A job is written in the same transaction as its cause | BullMQ, Graphile Worker |
| REST + OpenAPI | `@nestjs/swagger` 12.2 | Generates the typed client; easy to inspect | GraphQL: no need here, and harder to rate limit |
| React + Vite for admin | same as storefront | Shared skills, tokens and client | Next.js: admin needs no SEO |
| TanStack Query and Table | 5.108 / 9.3 | Caching, invalidation, large tables | Hand-written fetching in contexts |
| S3-compatible storage | provider to choose | Files outlive servers. Local adapter for development | Files on the API disk |
| Docker Compose + Nginx | n/a | One server is enough at launch | Kubernetes |

Tailwind stays at 3.4 in the storefront: moving to 4 brings visual risk and no customer benefit now. React Router
stays on 7 with the security update.

## 4. Backend modules

| Group | Modules | May call |
|---|---|---|
| Identity | auth, rbac, customers, staff, addresses | notifications |
| Catalogue | products, variants, categories, collections, attributes, media | media storage |
| Stock | inventory | n/a |
| Selling | cart, wishlist, checkout, orders, coupons, shipping | catalogue, inventory, payments |
| Money | payments, refunds, reconciliation | orders (events only) |
| After sale | returns, reviews | orders, inventory, refunds |
| Engagement | notifications, content | n/a |
| Platform | audit, security-events, settings, analytics, neshan, health | n/a |

Rules:

1. A module changes only its own tables. Others go through its service.
2. Controllers handle HTTP only. Services hold rules. A repository class appears only where SQL is non-trivial (inventory, orders, reports).
3. Cross-module effects after a commit are background jobs, written in the same transaction and run by the worker. No SMS is lost or sent for an order that rolled back.
4. One exception filter produces every error response. Logs are JSON (pino) with a request id and a redaction list.

## 5. The checkout transaction

One database transaction, `READ COMMITTED`:

1. Look up `(customer_id, idempotency_key)`. Found with the same request hash: return that order. Different hash: `409`.
2. Load variants from the database. Compute prices, coupon, shipping and total on the server. If the total differs from what the customer saw, return `409 PRICE_CHANGED` with the new quote.
3. For each variant **in id order** (prevents deadlocks), run a conditional update:
   `UPDATE stock_levels SET reserved = reserved + :q WHERE variant_id = :v AND on_hand - reserved >= :q`.
   No row updated: roll back with `409 OUT_OF_STOCK`.
4. Increment coupon usage with the same conditional pattern.
5. Insert order, item snapshots, reservations (15 minutes), payment attempt and background job. Commit.
6. Only then call the payment provider. No network call happens inside the transaction.

A CHECK constraint (`reserved <= on_hand`) blocks overselling even if application code is wrong.

## 6. State machines

```mermaid
stateDiagram-v2
  [*] --> PENDING_PAYMENT
  PENDING_PAYMENT --> PAID: provider verified
  PENDING_PAYMENT --> EXPIRED: reservation timeout, provider confirms unpaid
  PENDING_PAYMENT --> CANCELLED: customer or staff
  PENDING_PAYMENT --> PAYMENT_REVIEW: provider result unknown
  EXPIRED --> PAYMENT_REVIEW: late successful payment
  PAYMENT_REVIEW --> PAID: confirmed and stock available
  PAYMENT_REVIEW --> CANCELLED: unpaid, or refunded
  PAID --> PROCESSING
  PROCESSING --> PACKED
  PACKED --> SHIPPED
  SHIPPED --> DELIVERED
  PAID --> CANCELLED: with refund
  PROCESSING --> CANCELLED: with refund
```

Returns after delivery have their own state machine; the order stays `DELIVERED`.

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> REDIRECTED: provider token received
  CREATED --> FAILED
  REDIRECTED --> VERIFYING: callback or re-check job
  REDIRECTED --> CANCELLED: provider confirms cancelled
  VERIFYING --> SUCCEEDED
  VERIFYING --> FAILED
  VERIFYING --> UNKNOWN: timeout or ambiguous answer
  UNKNOWN --> VERIFYING: scheduled retry
```

## 7. Payment integrity

- Provider interface: `create`, `verify`, `inquire`, `refund`, plus capability flags, since not every gateway supports the last two.
- The browser return is only a hint. The server locks the attempt row, calls the provider's verify API, and compares amount and order. Only then is the order `PAID`, stock consumed and the background job written, in one transaction.
- Repeated callbacks find the attempt finished and return the same result. The database also allows only one `SUCCEEDED` attempt per order.
- A late payment after expiry tries to reserve again. If stock is gone, it goes to review and refund.
- Staff cannot mark an online payment as paid. They can only trigger a new check.
- A daily job compares our records with the provider's report.
- The sandbox adapter is refused at startup when `NODE_ENV=production`, and a test proves it.
- The provider's own rules (IP allow-listing, verify deadline, settlement step, rial or toman) are taken from its current documentation once chosen.

## 8. Money, time, language

- Rials as `bigint` in the database, strings in JSON, `BigInt` or safe integers in code. Prices are whole tomans, so display is an exact division by 10. **Current catalogue numbers are tomans and are multiplied by 10 at import.**
- Percentages are basis points. Coupon splits use the largest-remainder method so lines always add up (fixes F-05).
- Timestamps are UTC (`timestamptz`). Jalali dates and `Asia/Tehran` exist only in the presentation layer and in business-day calculations.
- Input accepts Persian, Arabic and Latin digits. Phones are stored as `+989…`.

## 9. Media

Upload goes to the API, which checks size and real file type, re-encodes with `sharp`, strips metadata, and writes AVIF and WebP
renditions under a random key. The originals bucket is private. SVG uploads are refused.

## 10. Search engines

The storefront is client-rendered, which weakens product pages in search and link previews. Recommended for launch: the API serves the HTML shell for
product, category and content URLs with the correct title, description, Open Graph and JSON-LD, and generates the sitemap. Full server rendering is a larger change, to be decided on real traffic.

## 11. Environments

| | Development | Staging | Production |
|---|---|---|---|
| Data | Fixtures | Synthetic | Real |
| Payment, SMS | Sandbox adapters | Provider sandbox if offered | Real |
| Storage | Local folder | S3 bucket | S3 bucket, versioned |
| OTP | Printed to the local log only | Allow-listed test phones, random codes | Real SMS only |

Hosting location matters: Iranian gateways and SMS providers often accept requests only from registered or domestic IPs. Confirm with the chosen providers before renting servers.
