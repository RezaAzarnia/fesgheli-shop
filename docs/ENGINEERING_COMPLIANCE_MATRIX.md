# Engineering compliance matrix

What the [standards](ENGINEERING_STANDARDS.md) require, and how far each point is proven. Requirement by requirement, per phase: [REQUIREMENTS_TRACEABILITY_MATRIX.md](REQUIREMENTS_TRACEABILITY_MATRIX.md).

Statuses, in order: Not Applicable, Not Assessed, Planned, Partially Implemented, Implemented, Tested (passed on the development PC), Independently Verified (also passed in CI, staging or with the real provider), Approved (by the owner).
CI evidence: the runs named below. Run 2 could hide a failed step in the jobs `api` and `storefront`, so later runs count. A status is never raised without evidence.

| ID | Domain | Module | Phase | Risk | Implementation | Test | Evidence | Status | Remaining risk | Approval |
|---|---|---|---|---|---|---|---|---|---|---|
| ENG-01 | Architecture | All | 1 | Medium | [ADR 0001](adr/0001-modular-monolith.md), `apps/api/src` | Type check, lint | [Phase 1](PHASE_1_REPORT_FA.md) | Tested | Module borders are kept by review, not by a tool | |
| ENG-02 | Lifecycle sheets | All | 1 onward | Low | [Template](ENGINEERING_STANDARDS.md) | Review | Sheets in the architecture documents | Implemented | Depends on discipline | |
| ENG-03 | Database integrity | database | 1 | High | `prisma/migrations` | `database.test.ts` | [Phase 1.1](PHASE_1_1_REPORT_FA.md) | Tested | | |
| ENG-04 | Schema draft of release 1.0 | database | 3 to 5 | Medium | [schema-draft.sql](database/schema-draft.sql) | `check-schema.mjs`, 28 checks | 59 tables | Planned | Embedded database, one connection | |
| ENG-05 | Retention and deletion | database | 2 to 7 | High | [DATA_RETENTION_POLICY.md](DATA_RETENTION_POLICY.md), `auth.cleanup` | Session cleanup in `customer.test.ts` | [Phase 2](PHASE_2_REPORT_FA.md) | Partially Implemented | Legal periods not confirmed | D-23 |
| ENG-06 | External calls | SMS, payment, map | 2, 4 | High | `src/sms`, [ERROR_HANDLING_POLICY.md](ERROR_HANDLING_POLICY.md) | `unit/sms.test.ts` | [Phase 2](PHASE_2_REPORT_FA.md) | Partially Implemented | No provider chosen | D-06, D-07 |
| ENG-07 | Background jobs | jobs | 1.1 | High | `src/jobs`, [ADR 0004](adr/0004-background-jobs.md) | `jobs.test.ts` | [Phase 1.1](PHASE_1_1_REPORT_FA.md) | Tested | Delivery is at least once, so each handler must be repeatable | |
| ENG-08 | Push notifications | notifications | After 1.0 | Low | [NOTIFICATION_ARCHITECTURE.md](NOTIFICATION_ARCHITECTURE.md) | None | Design only | Planned | Reach in Iran unknown | |
| SEC-01 | Least privilege in the database | database | 1 | High | `init-roles.sql`, migrations | `database.test.ts` | [Phase 1](PHASE_1_REPORT_FA.md) | Tested | Production roles not created | |
| SEC-02 | Separate development and test data | database | 1 | High | `fesgheli.ps1`, `test/helpers/env.ts` | Row counts before and after | [Phase 1](PHASE_1_REPORT_FA.md) | Tested | | |
| SEC-03 | Configuration and secrets | config | 1 | High | `config/env.ts`, `check-secrets.mjs` | `env.test.ts` | [Phase 1](PHASE_1_REPORT_FA.md) | Tested | Production secret store in Phase 7 | |
| SEC-04 | Request validation, safe errors, limits | http | 1 | High | `app.ts`, `problem.ts` | `security/http.test.ts` | [Phase 1](PHASE_1_REPORT_FA.md) | Tested | Repeated for each new route | |
| SEC-05 | Rate limiting between processes | rate-limit | 1 | High | `rate-limiter.ts` | `limits.test.ts` | [run 8](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51967578111) on `fa739f9` | Independently Verified |  | |
| SEC-06 | Clean logs, privacy | logging | 1 | High | `redact.ts`, `logger.ts`, `fatal.ts` | `redact.test.ts`: 20 number formats in 3 kinds of digits; `logger.test.ts`; `security/http.test.ts` | [run 8](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51967578111) on `fa739f9` | Independently Verified | New kinds of secrets must be added | |
| SEC-07 | Dependencies | supply chain | 1 | Medium | Lock files, exact versions | `npm audit` | 0 findings, [run 8](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51967578111) on `fa739f9` | Independently Verified | Semgrep rule packs are not pinned | |
| SEC-08 | Append-only audit trail | database | 1 | High | Trigger and grants | `database.test.ts` | [Phase 1](PHASE_1_REPORT_FA.md) | Tested | A database superuser can still change it | |
| SEC-09 | Customer sign-in | auth | 2 | Critical | `src/auth`, [design](AUTHENTICATION_ARCHITECTURE.md) | `auth/customer.test.ts` | [Phase 2](PHASE_2_REPORT_FA.md) | Tested | No real SMS provider; SIM swap | D-06 |
| SEC-10 | Staff sign-in and MFA | staff | 2 | Critical | `src/staff` | `auth/staff.test.ts` | [Phase 2](PHASE_2_REPORT_FA.md) | Tested | No screen yet; hash cost to be measured on the real server |  |
| SEC-11 | Sessions and devices | auth, staff | 2 | Critical | [Design](SESSION_AND_DEVICE_MANAGEMENT.md) | `auth/*.test.ts` | [Phase 2](PHASE_2_REPORT_FA.md) | Tested |  |  |
| SEC-12 | Permissions, separation of duties | access | 2 | Critical | `src/access`, [matrix](PERMISSION_MATRIX.md) | `auth/access.test.ts` | [Phase 2](PHASE_2_REPORT_FA.md) | Tested | Refund by two people comes in Phase 4 | D-05 |
| SEC-13 | CSRF, CORS, origin | access | 2 | High | `access.guard.ts`, `app.ts` | `auth/access.test.ts` | [Phase 2](PHASE_2_REPORT_FA.md) | Tested | Real domains and TLS in Phase 7 |  |
| SEC-14 | Audit trail content | audit | 2 | High | `src/audit` | `auth/staff.test.ts` | [Phase 2](PHASE_2_REPORT_FA.md) | Tested | Copy outside the server in Phase 7 |  |
| SEC-15 | Privacy, customer requests | customers | 6 | High | [DATA_RETENTION_POLICY.md](DATA_RETENTION_POLICY.md) | None | Policy only | Planned | Legal review | D-23 |
| CON-01 | Atomic counters | redis | 1 | High | Lua scripts | `redis/contract.test.ts` | [Phase 1](PHASE_1_REPORT_FA.md) | Tested | Garnet needs a special setting | |
| CON-02 | Checkout, stock, payment, refund | orders | 4 | Critical | [CONCURRENCY_AND_IDEMPOTENCY.md](CONCURRENCY_AND_IDEMPOTENCY.md) | None | Design only | Planned | All of it | |
| OPS-01 | Health, recovery after a crash | infra | 1 | Medium | `health`, `fesgheli.ps1` | `test-environment.ps1` | [Phase 1.1](PHASE_1_1_REPORT_FA.md) | Tested | Power loss not simulated | |
| OPS-02 | Backup and restore | infra | 1 | Critical | `fesgheli.ps1`, `run-scope.ps1`, [policy](BACKUP_AND_DISASTER_RECOVERY.md) | `test-environment.ps1` 40 checks, `test-run-scope.ps1` 22 checks; restore in CI | Local, also two runs at once; [run 8](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51967578111) on `fa739f9` | Partially Implemented | Backups are on the same PC, not encrypted | D-22 |
| OPS-03 | Real Redis | redis | 1.1 | Medium | `ci.yml` | 312 passed, 0 skipped, on Redis 8.2 | [run 8](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51967578111) on `fa739f9`, `tests.log` | Independently Verified | Phase 2 code has not run on it | |
| OPS-04 | CI pipeline and gate | infra | 1.1 | High | `ci.yml`, `check-ci.mjs` (25 ways to hide a failure), [GIT_WORKFLOW.md](GIT_WORKFLOW.md) | A failing test behind `tee` turned the run red, on purpose | Red on purpose: [run 5](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51962657618) on `87cab39`; green: [run 8](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51967578111) on `fa739f9` | Independently Verified | Rules for `master` need the GitHub Pro plan | |
| OPS-05 | Docker | infra | 1.1 | Medium | `Dockerfile`, `infra/docker` | `check.sh`, 8 checks | [run 8](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51967578111) on `fa739f9`, `docker.log` | Independently Verified | Phase 2 settings have not run | |
| OPS-07 | Request traceability | http | 1 | High | `app.ts`, `unreadable.ts` | `security/http.test.ts`, `limits.test.ts` | [run 8](https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/51967578111) on `fa739f9` | Independently Verified | | |
| OPS-06 | Monitoring and alerts | infra | 7 | High | None | None | None | Planned | | |
