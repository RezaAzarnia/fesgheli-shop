# Development roadmap

Each phase has its own branch and ends with a written report, test output and **your approval**. The next phase does not start before that.
No calendar dates are given: the biggest unknowns are provider contracts, legal texts and photography, which are outside the code.

## 1. Order and dependencies

```mermaid
flowchart LR
  P0[0 Audit and plan] --> P1[1 Backend base and database]
  P1 --> P2[2 Sign-in, permissions, security]
  P2 --> P3[3 Catalogue and stock]
  P3 --> P4[4 Cart, orders, payment, shipping]
  P4 --> P5[5 Admin]
  P5 --> P6[6 Storefront UI and API]
  P6 --> P7[7 Testing, hardening, deployment]
```

Within that order, storefront catalogue pages could be connected once Phase 3 is approved. This plan keeps your sequence unless you say otherwise.

**Decided by the owner on 2026-12-27 (D-34):** each phase builds one complete path of the shop, from the database to the admin and the storefront. New order: 3 goods and stock, 4 a full purchase in the sandbox, 5 daily running (purchases, expenses, profit, returns, coupons, content, reports), 6 customer-ready storefront, 7 launch. Reason: [ECOMMERCE_AUDIT_FA.md](ECOMMERCE_AUDIT_FA.md), section 7. Where the older texts of phases 3 to 6 below differ, this order holds.

## 2. Phases

Every phase follows [ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md), closes against [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) and ends with an update of [ENGINEERING_COMPLIANCE_MATRIX.md](ENGINEERING_COMPLIANCE_MATRIX.md).

### Phase 1: backend base and database
- **Branch:** `phase-1/backend-foundation`.
- **State: Phases 1 and 1.1 verified in CI, Docker and on real Redis; merged into `master` with `237f3ec`.** Results: [Phase 1](archive/PHASE_1_REPORT_FA.md), [Phase 1.1](archive/PHASE_1_1_REPORT_FA.md). Daily use: [LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md).
- **Not in it, by the approved Phase 1 scope:** the Neshan module. It moves to Phase 4, where addresses are built.
- **Work:** update vulnerable packages; version compatibility spike; NestJS API; native Windows environment; compose files with PostgreSQL and Redis; configuration validation; logging, errors, health; first migration with the six Phase 1 tables only (provinces, cities, store_settings, audit_logs, security_events and an outbox that Phase 1.1 replaced); backup and restore check; CI definition.
- **Accepted when:** one command starts everything from a clean clone; migrations run on an empty database; malformed requests do not crash the API; storefront tests are no worse than the baseline; `npm audit` shows no critical or high issue.

### Phase 2: sign-in, permissions, security
- **State: verified in CI, Docker and on real Redis, independently reviewed; merged into `master` with `178ac20` by order of the owner on 2026-12-27, and proven there by [run 15](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/52061791703).** The merge accepts none of the open risks: see the release gates in section 3. Result: [PHASE_2_REPORT_FA.md](PHASE_2_REPORT_FA.md).
- **Work:** OTP with sandbox SMS, sessions, staff password and MFA, roles, audit log, rate limits, CSRF.
- **Accepted when:** every route has a declared rule; the wrong-identity matrix passes; OTP limits, expiry and revocation tests pass; production start is refused with sandbox adapters.

### Phase 3: catalogue and stock
- **State: approved by the owner on 2026-12-27, implementation by packages.** [PHASE_3_PLAN_FA.md](PHASE_3_PLAN_FA.md). Package 1 holds the database and API of the base lists, package 2 those of products, variants, prices and collections; package 3 pictures, publishing and the sample goods as drafts, package 4 the stock ledger, package 5 the search and the public catalogue; panel pages wait for D-12.
- **Work:** products, variants, categories, media pipeline, search and filters, stock and ledger, import of current products as drafts.
- **Accepted when:** 35 products imported with correct rial prices and unchanged slugs; unsafe uploads refused; ledger equals stock after a random-operation test; list queries meet the speed target on synthetic data.

### Phase 4: cart, orders, payment, shipping
- **Work:** cart, coupons, quote, checkout, reservations, state machines, payment interface with sandbox, reconciliation, refunds, shipping, returns, notifications.
- **Needs for the real adapter:** chosen gateway, merchant account and test access. Without them the phase can finish on the sandbox, and the real adapter becomes a separate gate before launch.
- **Accepted when:** the concurrency, duplicate callback, late payment, idempotency and price manipulation tests pass on real PostgreSQL.

### Phase 5: admin
- **Needs:** approved admin prototype and roles.
- **Work:** the release 1 modules of [ADMIN_MODULES.md](ADMIN_MODULES.md), in this order: orders, products and variants, stock, shipping, payments and refunds, returns, customers, content, coupons, reviews, reports, notifications, staff, audit, settings. The dashboard comes last, because it summarises the others.
- **Accepted when:** each module has real data, all states, permissions tested in the API and the interface, and audited writes.

### Phase 6: storefront UI and API
- **Needs:** approved homepage prototype, policy texts (at least drafts).
- **Work:** typed client, replace browser storage, UI plan, six new pages, metadata and sitemap.
- **Accepted when:** no demo data or simulated payment remains in the production bundle; before and after screenshots are approved; end-to-end tests pass against the real API.

### Phase 7: testing, hardening, deployment
- **Needs:** hosting, domain, real providers, photos, legal texts.
- **Work:** independent test pass, security review, load test, backup restore, monitoring, runbooks, staging rehearsal.
- **Accepted when:** the launch checklist in [TESTING_AND_ACCEPTANCE_PLAN.md](TESTING_AND_ACCEPTANCE_PLAN.md) is signed. An outside penetration test is recommended.

## 3. Decisions needed from you

| # | Decision | Recommendation | Blocks |
|---|---|---|---|
| D-01 | Stack and architecture | **Approved.** Release 1.0 scope confirmed: purchases, costs, expenses, profit and manual in-store sales included | |
| D-02 | Development install | **Done:** portable PostgreSQL and Garnet on drive D. Docker later | |
| D-20 | Background jobs | **Decided in Phase 1.1:** pg-boss on PostgreSQL ([ADR 0004](adr/0004-background-jobs.md)) | |
| D-21 | Remove `back/` (old map server, unused) | **Done on 2026-12-27.** The map key comes from `config\map.env` outside the repository. The map module itself stays in Phase 4 | |
| D-22 | Second place for backups outside this PC, who holds the key copies, RPO 15 min, RTO 4 h. Encryption is **done** ([ADR 0009](adr/0009-encrypted-backups.md)) | [Checklist](BACKUP_AND_DISASTER_RECOVERY.md), section 3 | Launch |
| D-23 | Legal retention of orders, payments and customer data | Ask your accountant and lawyer; nothing is deleted until then | Launch |
| D-24 | Protection of the SMS budget | **Done:** own puzzle, hourly budget ([ADR 0008](adr/0008-sms-abuse.md)). **Open, not accepted:** many addresses together can still use up the shop's budget, [THREAT_MODEL.md](THREAT_MODEL.md), section 5 | Real SMS |
| D-25 | Lockout of one chosen phone number for a day | **Open, not accepted:** [THREAT_MODEL.md](THREAT_MODEL.md), section 5 | Real SMS |
| D-26 | Independent review of the last P3 corrections of Phase 2 (`89c81b2`, `353ea97`) | **Reviewed on 2026-12-27:** no P0 or P1. Two P2 and several P3 repaired ([report](PHASE_2_REPORT_FA.md), section 10), merged with `d540b89`, CI run 19 green. **Open** until the owner accepts them | Real SMS, launch |
| D-03 | Brand spelling | **Fesgheli, pending final confirmation.** Kept in one setting | Launch |
| D-04 | Remove unused Parsimap code | **Done** after checking dependencies | |
| D-05 | People and their roles, second owner | Two owners. Eight roles as in [PERMISSION_MATRIX.md](PERMISSION_MATRIX.md); check what each may do | Phase 5, launch |
| D-06 | SMS provider | Choose by delivery rate and template approval | Real SMS |
| D-07 | Payment gateway(s) | One gateway at launch | Real payment |
| D-08 | Stock hold time | 15 minutes, longer if the gateway session is longer | Phase 4 |
| D-09 | Refunds with one manager | Second approval above a set amount | Phase 4 |
| D-10 | Shipping methods, prices, slots, free limit (now 800,000 toman) | Needs your carrier data | Phase 4 |
| D-11 | Return rules (site now says 7 days) | Confirm with a lawyer | Phase 4, 6 |
| D-12 | Approve the admin pages of Phase 3 | The first look was refused on 2026-12-27. Three new designs are ready: [ADMIN_DESIGN_CHOICE_FA.md](ADMIN_DESIGN_CHOICE_FA.md); the work flows of [ADMIN_PANEL_REVIEW_FA.md](ADMIN_PANEL_REVIEW_FA.md) still hold. **No panel page is built before the owner approves** | Every panel page of Phase 3 |
| D-13 | Approve the homepage and shopping path prototypes | Approve or comment | Phase 6 |
| D-14 | Search metadata approach | Server-provided metadata first | Phase 6 |
| D-15 | Real product photos; replace 15 damaged ones | Start now, usually slow | Launch |
| D-16 | Phone, address, guild number, eNAMAD, invoice and tax duties | Confirm with your accountant | Launch |
| D-17 | Evidence for organic and anti-allergy claims | Remove until proven | Launch |
| D-18 | Remove invented reviews and ratings | Remove | Launch |
| D-19 | Hosting, storage, CDN; production server, domain, TLS and `TRUSTED_PROXIES` | Decide after D-06 and D-07 | Launch |
| D-27 | Suppliers, purchases and expenses | **Decided:** Phase 5. Until then buying prices are entered by hand, behind their own right | |
| D-28 | Sizes | **Decided:** age, number, text, height, free, own sizes of a brand, guides, order. The numbers 30 to 50 stay as a system. Sizes of the 35 products are confirmed from the garment before publishing: [review](PRODUCT_SIZE_REVIEW_FA.md) | |
| D-29 | Who sees buying prices | **Decided:** only holders of the financial right; not the warehouse | |
| D-30 | Where photos stay until D-19 | **Decided:** drive D, behind an interface that allows an object store later | |
| D-31 | Product code (SKU) | **Decided:** made by the system; own codes and barcodes allowed; never twice | |
| D-32 | Category and collection | **Decided:** two separate things. A product may be in several collections | |
| D-33 | ADRs [0010](adr/0010-stock-kept-by-the-ledger.md) to [0013](adr/0013-persian-search.md) | **Accepted:** approved on condition of an independent review; reviewed on 2026-12-27: no P0, two P1 and 23 P2, worked into the ADRs and the schema draft | |
| D-34 | Complete paths instead of layers | **Decided:** yes | |
| D-35 | Brands | **Decided:** optional | |
| D-36 | Stocktaking | **Decided:** in the panel and with Excel; every change traceable | |
| D-37 | BullMQ: a library that the app does not use | **Done on 2026-12-27:** library and its probe removed. The probe of plain Redis commands stays and now fails CI on real Redis ([ADR 0003](adr/0003-garnet-in-development.md)) | |
| D-38 | Tree of categories | **Decided:** by kind of garment, sleepwear included; girls, boys and unisex are an attribute; collections fill themselves from any attributes; nothing about categories in source code; today's addresses are kept as far as possible | |
| D-39 | A new right `costs.write` to enter buying prices | **Decided:** owner and holders of the financial right, enforced by the server | |

### Release gates

Ordered by the owner on 2026-12-27. Merged code is not a released product: each line stays closed until every decision in it is solved, or accepted by the owner in writing here.

| Gate | Closed until | Held by |
|---|---|---|
| Sending real SMS | D-06, D-24, D-25, D-26 | No real provider exists in the code: `SMS_PROVIDER` knows only `none` and `sandbox`, and production refuses `sandbox` |
| Production | The gate above, D-05, D-19, D-22, D-23, and every other decision above that blocks the launch | No server exists. Secrets, HTTPS origins and proxies are checked at the start of the API |

## 4. Main project risks

| Risk | Response |
|---|---|
| Gateway or SMS contract is late | Adapters; sandbox work continues |
| New major versions are not compatible with each other | Spike first, pin the previous major |
| Photos and texts are late | Started now, tracked as launch blockers |
| Scope growth in the admin | Release 1.0 is fixed. Later: full till, campaigns, delivery slots, loyalty, full accounting |
| Prisma cannot express some rules | Raw SQL migrations, already in the draft |
