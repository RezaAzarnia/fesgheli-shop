# Testing and acceptance plan

A successful build proves only that the code compiles. Each phase report includes the commands, their output, and anything skipped.

## 1. Layers

| Layer | Tool | Covers | Runs |
|---|---|---|---|
| Unit | Vitest | Money, coupon split, digits, phone, Jalali, state machines | Every push |
| Property | fast-check | Any order's lines add up; stock never negative | Every push |
| Database | Vitest + Testcontainers, real PostgreSQL | Constraints, triggers, migrations | Every push |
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

Smoke 3 of 3, routes 58 of 58, flows 43 of 44 (known failure F-01). No phase may lower these. When behaviour changes on purpose, the changed test is named in the report.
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

## 4. End-to-end journeys

1. Guest fills a cart, signs in by OTP, cart merges, pays in the sandbox, sees the order.
2. Payment fails, customer retries, pays.
3. Staff signs in with MFA, moves the order to shipped with a tracking code, customer sees it.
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
| Admin prototype | Built: dashboard, orders, variants. Other modules are placeholders |
| Homepage prototype | Built |
| Persian report | [PHASE_0_REPORT_FA.md](PHASE_0_REPORT_FA.md) |
| Baseline tag and separate branch | `baseline/pre-phase-0`, `phase-0/audit-and-architecture` |
| Existing application code unchanged | Yes |
| Owner approval | **Pending** |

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
- [ ] Staff trained; MFA active for everyone; two owners
- [ ] Rollback rehearsed
