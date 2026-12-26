# Engineering compliance matrix

State at the end of Phase 1, 2026-12-26. Meanings: [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md). **Nothing is Verified yet**: that needs a run outside this PC.

| Requirement ID | Requirement | Module | Implementation Phase | Implementation Status | Test Status | Evidence | Remaining Risk |
|---|---|---|---|---|---|---|---|
| ENG-01 | Principles, modular monolith | All | 1 | Implemented | Tested | [ADR 0001](adr/0001-modular-monolith.md); strict build and lint | No business module exists yet |
| ENG-02 | Lifecycle sheet before each feature | All | 1 onward | Implemented | n/a | Template and first example in [ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md) | Depends on discipline; checked at each phase end |
| ENG-03 | Sessions and devices | auth | 2 | Planned | None | [Design](SESSION_AND_DEVICE_MANAGEMENT.md); draft tables | All of it |
| ENG-04a | SMS lifecycle | notifications | 2, 4 | Planned | None | [Design](NOTIFICATION_ARCHITECTURE.md); draft tables | No provider chosen |
| ENG-04b | Push notifications | notifications | After 1.0 | Planned | None | Design only, by instruction | Availability for customers in Iran unknown |
| ENG-05a | Schema of the six Phase 1 tables | database | 1 | Tested | Passed | `database.test.ts`: 28 tests, drift check | CI has not run |
| ENG-05b | Schema draft for release 1.0 | database | 3 to 5 | Planned | Draft checks passed | `check-schema.mjs`: 28 checks, 60 tables | Embedded database, one connection |
| ENG-05c | Retention and cleanup jobs | database | 2 to 5 | Planned | None | [Policy](DATA_LIFECYCLE_POLICY.md) | Legal periods not confirmed |
| ENG-06 | External calls: timeout, retry, unknown result | payment, SMS, map | 2, 4 | Planned | None | [Policy](ERROR_HANDLING_POLICY.md) | No provider, no real call |
| ENG-07 | Tests per module | All | 1 | Tested | Passed | 141 backend, 106 storefront tests | CI has not run |
| ENG-08 | Documents and decision records | docs | 1 | Implemented | n/a | This folder and [adr/](adr/) | ADR 0004 needs a decision |
| SEC-01 | Least-privilege roles | database | 1 | Tested | Passed | `database.test.ts`; API refuses a stronger role | Production roles not created |
| SEC-02 | Development and test fully separate | database | 1 | Tested | Passed | Role tests; row counts before and after each run |  |
| SEC-03 | Environment validation, secure defaults | config | 1 | Tested | Passed | `env.test.ts`: 20 tests |  |
| SEC-04 | Secret management | infra | 1 | Tested | Passed | `check-secrets.mjs`; folder permissions | Production secret store: Phase 7 |
| SEC-05 | Request validation | http | 1 | Tested | Passed | `http.test.ts` on test-only routes | Repeated for each real route |
| SEC-06 | Safe errors | http | 1 | Tested | Passed | `http.test.ts` |  |
| SEC-07 | Headers and CORS | http | 1 | Tested | Passed | `http.test.ts` | TLS and proxy: Phase 7 |
| SEC-08 | Distributed rate limiting | rate-limit | 1 | Tested | Passed | Two processes, one counter; Redis down | Real Redis untested |
| SEC-09 | Body, header and time limits | http | 1 | Tested | Passed | `http.test.ts`, slow client included |  |
| SEC-10 | Redaction and structured logs | logging | 1 | Tested | Passed | `redact.test.ts`; log test with planted secrets | New fields must be added to the list |
| SEC-11 | API versioning | http | 1 | Tested | Passed | `http.test.ts` |  |
| SEC-12 | Dependency scan | supply chain | 1 | Tested | Passed | `npm audit`: 0 in both packages on 2026-12-26 | Repeats only when someone runs it, until CI is on |
| SEC-13 | Append-only audit log | database | 1 | Tested | Passed | `database.test.ts`: refused even for the owner role | A superuser can still change it |
| SEC-14 | Sign-in, permissions, CSRF | auth | 2 | Planned | None | [SECURITY_ARCHITECTURE.md](SECURITY_ARCHITECTURE.md) | All of it |
| CON-01 | Atomic counters | redis | 1 | Tested | Passed | `contract.test.ts` | Garnet needs a special setting |
| CON-02 | Work queue without double processing | outbox | 1 | Tested | Passed | Pattern test: 6 workers, 200 rows | Worker itself not built |
| CON-03 | Checkout, stock, payment, refund | orders | 4 | Planned | None | [Policy](CONCURRENCY_AND_IDEMPOTENCY.md) | All of it |
| OPS-01 | Liveness and readiness | health | 1 | Tested | Passed | `http.test.ts`; services stopped and started |  |
| OPS-02 | Recovery after an outage or crash | infra | 1 | Tested | Passed | `test-environment.ps1` | Power loss not simulated |
| OPS-03 | Backup and restore | infra | 1 | Tested | Passed | Restore compared by rows and structure | Backups are on the same disk |
| OPS-04 | Management scripts | infra | 1 | Tested | Passed | `test-environment.ps1`: 25 checks | Tested on one PC |
| OPS-05 | Real Redis compatibility | redis | 1 | Implemented | **Not run** | Defined in `.github/workflows/ci.yml` | Differences unknown until it runs |
| OPS-06 | CI pipeline | infra | 1 | Implemented | **Not run** | `.github/workflows/ci.yml` | Needs approval to push |
| OPS-07 | Docker files | infra | 1 | Implemented | **Not run** | `infra/docker`, `apps/api/Dockerfile` | May contain errors |
| OPS-08 | Monitoring and alerts | infra | 7 | Planned | None |  |  |
