# Testing and acceptance plan

A successful build proves only that the code compiles. Each phase report includes the commands, their output, and anything skipped.

## 1. Layers

| Layer | Tool | Covers | Runs |
|---|---|---|---|
| Unit | Vitest | Money, coupon split, digits, phone, Jalali, state machines | Every push |
| Property | fast-check | Any order's lines add up; stock never negative | Every push |
| Database | Vitest on real PostgreSQL: native locally, service container in CI | Constraints, triggers, migrations | Every push |
| API | Vitest + HTTP + real PostgreSQL and Redis | Every endpoint, errors, contract | Every push |
| Authorisation | Generated from the route list | Every route × every identity | Every push |
| Concurrency | Same stack, parallel connections | Section 3 | Every push, longer run nightly |
| End to end | Playwright | Section 4 | Pull requests |
| Visual and responsive | Playwright screenshots | 390, 768, 1440 px; three themes | Pull requests |
| Accessibility | axe, plus manual | Main pages | Phases 5 to 7 |
| Security | gitleaks, npm audit, image scan, ZAP baseline | | CI; ZAP on staging |
| Load | k6 | Browsing and checkout | Phase 7 |

The embedded database used in Phase 0 is not a substitute for real PostgreSQL. SMS and gateway are fake only at the adapter edge.

## 2. Baseline to protect

Smoke 3 of 3, routes 58 of 58, flows 45 of 45. (Before the F-01 fix: 43 of 44; one new test covers the browser back button.) No phase may lower these. When behaviour changes on purpose, the changed test is named in the report.
The current scripts move into Playwright Test gradually, keeping their selectors.

## 3. Tests that must exist

| Area | Case | Expected |
|---|---|---|
| Access | No session, expired session, revoked session | 401 |
| | Customer A reads, edits or pays customer B's order | 404, no change |
| | Customer session on each admin route | 401 |
| | Staff without the permission | 403, recorded |
| OTP | Wrong, expired, reused, sixth attempt, another phone's code | Refused with the same message |
| | Resend too early, hourly limit | 429 |
| Price | Extra price, discount, total or status field | 422 |
| | Quantity 0, negative, fractional, huge | 422 |
| | Price changed after the quote | 409 with a new quote |
| Stock | 50 parallel checkouts for the last unit | One order, 49 `OUT_OF_STOCK` |
| | Two carts with the same items in opposite order | No deadlock |
| | Expiry job and payment callback at the same moment | One valid final state |
| Orders | Same idempotency key twice, at once | One order |
| | Same key, different content | 409 |
| Payment | Callback repeated 20 times in parallel | One payment, one stock movement, one SMS |
| | Forged, wrong amount, wrong order, reused reference | Not paid, event recorded |
| | Provider timeout | `UNKNOWN`, then resolved by the job |
| | Paid after expiry, stock gone | Review and refund |
| Refund | Same person approves; total above the payment | Refused |
| Coupon | Parallel use of the last redemption | One succeeds |
| Upload | SVG, HTML named .jpg, polyglot, decompression bomb, oversize | Refused |
| Content | Script payloads in every text field | Shown as text |
| Logs | Full checkout, then search the logs | No phone, code, cookie or token |
| Robustness | `GET //`, bad JSON, huge headers | 4xx, process alive |
| Production guard | Sandbox adapter with `NODE_ENV=production` | Refuses to start |

### Security tests by module

A module is not finished until its rows pass. "All" means the test is generated for every route.

| Topic | Test | Module | Phase |
|---|---|---|---|
| Authentication | Missing, expired, revoked and forged session | All | 2 |
| Authorisation, RBAC | Every route × every role; a new route without a rule fails the build | All | 2 |
| Staff sign-in | Password alone where the second factor is off; where it is on, no session before the second step; reused code; recovery code works once; reset needs a second person | Staff | 2 |
| Session security | New token at sign-in; cookie flags; role change ends sessions | Auth | 2 |
| OTP abuse | Attempts, resend, per phone and per IP limits; same answer for unknown phones | Auth | 2 |
| IDOR / BOLA | A second customer's address, order, return, invoice | Customer, orders, returns | 2, 4 |
| Privilege escalation | Staff editing own role; granting a permission they lack; customer token on admin routes | Staff | 2 |
| SQL injection | Payloads in search, sort, filter and import cells; lint rule against unsafe raw queries | Catalogue, admin lists | 1, 3 |
| XSS | Payloads in names, reviews, page content and addresses, in the shop **and** the admin | Content, reviews, orders | 3, 5, 6 |
| CSRF | Write without token, from another origin, with a simple content type | All writes | 2 |
| CORS | Unknown origin, `null` origin, look-alike domain | Base | 1 |
| SSRF | Private, loopback and metadata addresses; redirects; no user-supplied URL is fetched | Neshan, media, payment | 1, 3, 4 |
| Mass assignment | Unknown fields such as `role`, `price`, `status`, `isPaid` give 422 | All writes | 1 |
| File upload | Section 3 cases, plus Excel: formula cells, zip bomb, external links | Media, import | 3 |
| Rate limiting | Limit reached gives 429; forged `X-Forwarded-For`; Redis down | Base, auth | 1, 2 |
| Payment and price manipulation | Section 3 cases | Checkout, payment | 4 |
| Inventory race | 50 buyers, one unit; till and web at the same moment | Stock, orders | 4 |
| Duplicate payment callback | 20 in parallel | Payment | 4 |
| Audit logging | Every write leaves one record; update and delete refused by the database | All writes | 1, 2 |
| Secret management | gitleaks on history; start refused with missing or default secrets; no secret in logs or bundles | Base | 1 |
| Dependencies | `npm audit` with no critical or high; lock file enforced | All | 1 |

## 4. End-to-end journeys

1. Guest fills a cart, signs in by OTP, cart merges, pays in the sandbox, sees the order.
2. Payment fails, customer retries, pays.
3. Staff signs in, moves the order to shipped with a tracking code, customer sees it.
4. Customer requests a return; staff receives and inspects it; refund is approved by a second person.
5. Staff creates a product with variants and photos, publishes it, it appears in the shop.
6. Staff edits the homepage, previews, publishes, rolls back.
7. Journeys 1 to 3 on a 390 px phone.

Real gateway and SMS are tested by hand with a small real payment and its refund, before launch, with the owner present.

## 5. Targets

Proposed: API reads under 200 ms and checkout under 500 ms at the 95th percentile, excluding the gateway, at 50 requests per second on the chosen server. To be revised when expected traffic is known.
Coverage is reported but is not a goal by itself; pricing, stock, payment and permission code needs every branch tested.

## 6. Phase 0 acceptance

| Item | State |
|---|---|
| 12 required documents | Written |
| Admin prototype | Built: all 22 modules, 53 screens; 445 automatic checks passed |
| Homepage prototype | Built |
| Shopping path prototype | Built; 50 automatic checks passed |
| Database review | At that time 56 + 8 tables, 25 checks. Now 64 + 5 and 48 checks |
| Development PC check and install plan | [DEV_ENVIRONMENT_FA.md](archive/DEV_ENVIRONMENT_FA.md) |
| Persian report | [PHASE_0_REPORT_FA.md](archive/PHASE_0_REPORT_FA.md) |
| Baseline tag and separate branch | `baseline/pre-phase-0`, `phase-0/audit-and-architecture` |
| Existing application code | Two approved changes: F-01 fix and Parsimap removal |
| Owner approval | Conditional; prototypes and install plan **pending** |

## 7. Launch checklist

- [ ] All suites green on the release commit, with no unexplained skip
- [ ] No open critical or high security issue
- [ ] Real payment and refund done; reconciliation matches
- [ ] Real SMS delivered on the main Iranian operators
- [ ] Backup restored on a clean server within the target time
- [ ] Monitoring and alerts tested by causing a fault
- [ ] No sandbox adapter, demo data, invented review or placeholder contact detail
- [ ] Policy texts, invoice and seller information approved by the owner and advisers
- [ ] Real product photos in place
- [ ] Staff trained; second factor offered, on for the owner if they agree; two owners
- [ ] Rollback rehearsed
