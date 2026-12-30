# Requirements traceability

Each requirement of the owner's phase message, where it is built and what proves it. Status words: [ENGINEERING_COMPLIANCE_MATRIX.md](ENGINEERING_COMPLIANCE_MATRIX.md).
Phase 2 rows with "CI" also passed in [run 15](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/52061791703) on `178ac20`.
"External" means it needs GitHub, Docker or a provider that this PC does not have.

## Phase 1.1

| ID | Requirement | Where | Proof | Status |
|---|---|---|---|---|
| P1.1-01 | Checkpoint before the work, Phase 1 marked as locally verified | Tag `checkpoint/phase-1`, [roadmap](DEVELOPMENT_ROADMAP.md) | `git tag` | Tested |
| P1.1-02 | Repository on drive D | `D:\FESGHELI\fesgheli-shop` | 1090 of 1090 files equal by hash, `git fsck` clean, all tests from the new place | Tested |
| P1.1-04 | Choose a job queue by comparison and tests | [ADR 0004](adr/0004-background-jobs.md) | Trial of three options | Tested |
| P1.1-05 | Job engineering: retry, timeout, dead letters, duplicates, shutdown, crash | `src/jobs`, [document](BACKGROUND_JOB_ARCHITECTURE.md) | `test/jobs`, 37 tests | Tested |
| P1.1-06 | Garnet only for what is proven, defined outage behaviour | [ADR 0003](adr/0003-garnet-in-development.md) | `test/redis`, 19 tests; `limits.test.ts` | Tested |
| P1.1-06b | Same tests on real Redis | `ci.yml` | CI run 8 on `fa739f9`, again in run 15 on `178ac20` | Independently Verified |
| P1.1-07 | Private repository, secret and history scan, real CI run | `ci.yml`, `check-secrets.mjs` | Repository is private; scans clean; gate proven red and green in CI | Independently Verified |
| P1.1-08 | Docker build and compose start tested | `Dockerfile`, `infra/docker` | CI run 8 on `fa739f9`, again in run 15 on `178ac20` | Independently Verified |
| P1.1-09 | Backup and disaster recovery policy | [Document](BACKUP_AND_DISASTER_RECOVERY.md) | See P2-21 | Partially Implemented, decision D-22 |
| P1.1-10 | Old map server assessed and isolated | Removed on 2026-12-27, D-21 | Crash reproduced and fixed before the removal; nothing used it | Closed |
| P1.1-11 | Permanent rules for agents | `CLAUDE.md`, `AGENTS.md` | Files | Implemented |
| P1.1-13 | Quality gate, independent review | [Report](archive/PHASE_1_1_REPORT_FA.md) | Review by a second agent without the author's notes | Tested |

## Phase 2

Paths are inside `apps/api`; tests inside `apps/api/test`.

| ID | Requirement | Where | Proof | Status |
|---|---|---|---|---|
| P2-01 | Customer sign-in: number form, random code, HMAC, expiry, attempts, resend, single use, replay | `src/auth/otp.service.ts`, `phone.ts`, `customer-auth.ts` | `auth/customer.test.ts`, `unit/auth.test.ts` | Independently Verified (CI) |
| P2-02 | SMS adapter: errors, timeout, retry, cost limit, no double sending, impossible test provider in production | `src/sms`, `config/env.ts` | `unit/sms.test.ts`, `unit/env.test.ts` | Independently Verified (CI); real provider: external, D-06 |
| P2-02b | SMS delivery status | Message log | None | Planned for Phase 4, needs the provider's reports |
| P2-03 | Staff sign-in: Argon2id, password rules, second factor by choice (D-45), delay, recovery, controlled creation | `src/staff`, `src/auth/password.ts`, `totp.ts` | `auth/staff.test.ts`, RFC 6238 vectors | Independently Verified (CI) |
| P2-04 | First owner without a default password | `src/staff/create-owner-cli.ts` | `auth/staff.test.ts`, "first owner" | Independently Verified (CI) |
| P2-05 | Sessions: devices, expiry, revocation, rotation, fixation, limits, cleanup | `session-rules.ts`, `customer-sessions.ts`, `staff-sessions.ts`, `cleanup.ts` | `auth/customer.test.ts`, `auth/staff.test.ts` | Independently Verified (CI) |
| P2-06 | Refresh tokens and their reuse | Not used: [ADR 0006](adr/0006-opaque-sessions.md) | Reuse of a rotated session token is tested instead | Not Applicable |
| P2-07 | Permissions: deny by default, server side, no escalation | `src/access` | `auth/access.test.ts`: every route from the running app × every role | Independently Verified (CI) |
| P2-08 | Permission matrix | [PERMISSION_MATRIX.md](PERMISSION_MATRIX.md) | `unit/permission-matrix.test.ts` | Independently Verified (CI); the owner still has to confirm the rights, D-05 |
| P2-09 | IDOR, BOLA | Owner in the query | Two customers, two staff members | Independently Verified (CI) for sessions; repeated for each new resource |
| P2-10 | Mass assignment, input, output, errors | DTOs, `ProblemFilter` | `auth/access.test.ts`, `security/http.test.ts` | Independently Verified (CI) |
| P2-11 | CSRF, CORS | `access.guard.ts`, `app.ts` | `auth/customer.test.ts`, `auth/access.test.ts` | Independently Verified (CI) |
| P2-12 | SQL injection, XSS, SSRF | Prisma parameters; JSON only; no address from users is fetched | `security/http.test.ts`; hostile numbers and tokens | Independently Verified (CI) for today's routes; XSS again with the interfaces |
| P2-13 | Audit trail | `src/audit`, tables and triggers | `auth/staff.test.ts`, `integration/database.test.ts` | Independently Verified (CI) |
| P2-14 | Tamper protection | Trigger, grants | Refused even for the owner of the table | Partially Implemented: copy outside the server in Phase 7 |
| P2-15 | Failure tests: PostgreSQL, Redis, SMS down, restart, lost network, parallel use | Section "when a service is down", "interruptions" | `auth/customer.test.ts` | Independently Verified (CI) |
| P2-16 | Contracts and states for the interfaces | [AUTHENTICATION_ARCHITECTURE.md](AUTHENTICATION_ARCHITECTURE.md), section 4; `openapi.json` | The file is compared with the code | Implemented; screens in Phases 5 and 6 |
| P2-17 | Privacy and retention | [DATA_RETENTION_POLICY.md](DATA_RETENTION_POLICY.md) | Session cleanup | Partially Implemented, D-23 |
| P2-18 | End-to-end test in a browser | None: no screen uses the API yet | HTTP journeys with cookies, Origin and CSRF token | Planned for Phases 5 and 6 |
| P2-20 | Strangers cannot keep customers or staff out | Unconfirmed budget, puzzle, known browsers, reserve ([ADR 0008](adr/0008-sms-abuse.md)) | `auth/sms-abuse.test.ts`, `auth/customer.test.ts`, `auth/staff.test.ts` | Independently Verified (CI); the risk that remains needs the owner, D-24 |
| P2-21 | Backups encrypted, key kept elsewhere | `infra/backup`, `fesgheli.ps1`, [ADR 0009](adr/0009-encrypted-backups.md) | `infra/backup/check.sh`, `test-environment.ps1` | Independently Verified (CI); second place open, D-22; repairs merged with `d540b89`, D-26 |
| P2-22 | Only listed proxies are believed; no unsafe start in production | `common/proxy.ts`, `config/env.ts` | `security/proxy.test.ts`, `unit/env.test.ts`, real Nginx in `infra/docker/check.sh` | Independently Verified (CI) |
| P2-23 | A sensitive job never runs again by itself, and is never lost | `jobs/job-queue.ts`, `jobs/repair.ts` | `jobs/failure.test.ts` | Independently Verified (CI); first use in Phase 4 |
| P2-24 | Security rules of the same version every time | `infra/semgrep` | Planted faults are found; 121 rules, 156 files | Independently Verified (CI) |
| P2-19 | Same tests on real Redis, in CI and in Docker | `ci.yml`, `infra/docker` | 651 API tests on Redis 8.2 and PostgreSQL 18.7; 10 Docker checks | Independently Verified |

## Phase 3

Requirements P3-01 to P3-18 and their acceptance tests: [PHASE_3_PLAN_FA.md](PHASE_3_PLAN_FA.md). Their rows are added here with the work.

| Work | Where | Proof | Status |
|---|---|---|---|
| Module boundaries | `src`, [standards](ENGINEERING_STANDARDS.md) | `unit/modules.test.ts` | Tested |
| Categories, brands, colours, sizes of five kinds, size guides, attributes: database and API (D-28, D-38) | `src/catalog`, [sheet](modules/catalog-basics.md) | `auth/catalog.test.ts`, `auth/access.test.ts` | Tested. |
| Categories not fixed in the code (D-38) | Starter data written once by `starter-data` | `auth/catalog.test.ts`, "starter data" | Tested. The storefront shows the list of the server (`front/e2e/flows.cjs`, `first-visit`) |
| Buying price out of logs, right `costs.write` (D-39) | `common/redact.ts`, `access/permissions.ts` | `unit/redact.test.ts`, `auth/database.test.ts` | Tested; the column came with the products |
| Products, variants, SKU and barcode (A-14) | `src/products`, [sheet](modules/products.md) | `auth/products.test.ts`, "product", "variants" | API: tested. |
| Pictures without hidden data, publishing only when complete, old addresses (A-03, A-10, A-17, A-18) | `src/media`, `products/publishing.ts`, [sheet](modules/media.md) | `auth/media.test.ts` | API: tested. The place on a server is open (D-19) |
| The 35 sample products as drafts with an unchecked size (A-02, D-28) | `products/import.ts`, `scripts/storefront-products.mjs` | `auth/catalog.test.ts`, "the goods of the sample catalogue" | Tested: 35 products, 115 variants, twice without duplicates, exactly ten times the toman. Brought into development only by command |
| Sizes of a product replaced before its first publication (D-28) | `products.service.ts`, trigger `variants_size_is_fixed` | `auth/media.test.ts`, "another size system" | API: tested |
| Backup and restore of the pictures (A-19) | `infra/backup/backup.mjs`, `infra/windows/fesgheli.ps1` | `infra/backup/check.sh` in CI, `infra/windows/test-environment.ps1` | Tested. The server's own backup comes with phase 7 |
| Selling and buying prices with history (A-12, D-39) | `variants.service.ts`, trigger `variants_remember_price` | `auth/products.test.ts`, "prices", "buying prices", "price history" | API: tested |
| Stock only through the ledger, corrections once, low and out of stock, nightly comparison (A-04, A-05, A-06, ADR 0010) | `src/inventory`, triggers `movements_apply`, `variants_start_stock`, [sheet](modules/inventory.md) | `auth/inventory.test.ts` | API: tested with 10,000 random movements over 10 connections. Stocktaking and Excel: package 6 |
| Excel out and in, checked before it is applied; counting while goods are sold (A-15, A-16 within ADR 0015; A-17 has no object for Excel) | `src/excel`, `countStock` in `src/inventory/ledger.ts`, [sheet](modules/excel-and-count.md) | `auth/excel.test.ts`, `unit/workbook.test.ts`, `auth/inventory.test.ts`, "counting" | Tested, on 2026-12-30 also with the installed Microsoft Excel 16 (not part of CI): opened without a repair, saved unchanged it changes nothing, edits and formulas come in exactly |
| Persian search, filters with counts, sorting (A-07, A-08, A-09, ADR 0013) | `src/search`, `src/shop`, [sheet](modules/shop-catalogue.md) | `auth/shop.test.ts`, `unit/persian.test.ts`, `speed/catalogue.test.ts` | API: tested, also against a plain calculation with random goods and questions. Speed measured on the development PC |
| Public catalogue: goods, categories, collections, old addresses, nothing internal | `src/shop` | `auth/shop.test.ts`, "what the shop shows"; `auth/access.test.ts` | Tested, with the storefront ([sheet](modules/storefront-connection.md)) |
| Nothing invented in the shop; texts of the shop recorded by the owner | `src/settings`, [sheet](modules/shop-texts.md) | `auth/shop-texts.test.ts`, `front/e2e/{routes,flows,texts}.cjs` | API and storefront: tested. |
| Collections by hand and automatic (D-31) | `collections.service.ts`, `collection-rules.ts` | `auth/products.test.ts`, "collections" | API: tested, also in the public API |
| Panel in design B with the menu on the right (D-12): sign-in, first page, goods, pictures, lists, stock, counting, Excel, settings, colleagues, audit | `apps/admin`, [sheet](modules/admin-panel.md) | `apps/admin/e2e/{flow,pages}.cjs`, `apps/admin/test` | Tested with the real API in Chrome, five widths; reviewed three times by somebody who did not write it, five high faults fixed ([report](PHASE_3_REPORT_FA.md)). In Edge and in Playwright's Firefox as well. Two later looks at the count found three medium faults, fixed (`test/count-run.test.ts`, `flow.cjs`); a last look found none of medium severity or higher. No real phone, no Safari. Remaining: a lost answer to a count can ask for a recount |
| Many customers behind one address | `rate-limit.guard.ts`, `one-line.ts`, [numbers](SECURITY_ARCHITECTURE.md) | `security/limits.test.ts`, `speed/catalogue.test.ts`, `front/e2e/flows.cjs`, `server-away` | Tested on the development PC and reviewed; to be measured on the real server. Not against many addresses at once, nor a whole IPv6 /48 |

## Phase 4

Sheet: [orders.md](modules/orders.md). Decision: [ADR 0017](adr/0017-orders-and-payments.md). API tests in `apps/api/test/auth/orders.test.ts`, browser tests in `front/e2e/flows.cjs`.

| Work | Where | Proof | Status |
|---|---|---|---|
| Cart on the server for guests and customers; the cart of a guest comes along at the sign-in | `src/orders/cart.service.ts`, `ShopProvider` | API tests; suite `checkout` | Tested |
| Sign-in, names and addresses of customers | `src/auth`, `src/orders/delivery.service.ts`, `AccountProvider` | API tests; suites `account`, `sign-in-page` | Tested; real SMS: external, D-06 |
| Price of sending, set by the owner (D-10) | `shipping_methods` | API tests; suite `checkout` | API and storefront: tested. The checkout stays closed until the owner sets one |
| Order with held goods, one for each key, at the price that was shown (D-08) | `orders.service.ts`, triggers `reservations_apply`, `orders_rules` | API tests, "at the same moment"; suite `checkout-when-things-change` | Tested |
| Payment: success, failure, silence, late and second payments | `payments.service.ts`, `gateway.ts`, `order-jobs.ts` | API tests; suites `checkout`, `checkout-when-things-change` | Tested with the test gateway only; a real one needs the approval of the owner |
| Orders in the panel: stages, tracking code, cancelling, a payment in review, invoice on paper, ways of sending | `apps/admin/src/pages/{Orders,OrderPage,Shipping}.tsx`, [sheet](modules/admin-panel.md) | `apps/admin/e2e/orders.cjs`, `apps/admin/test/orders.test.ts` | Tested. Giving money back does not exist yet: the panel only says what is owed |
| Invoice without tax and economic number (D-16) | `InvoicePage` | suites `checkout`, `routes` | Tested; its legal form is for the owner to confirm |
