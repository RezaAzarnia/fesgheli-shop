# Engineering standards

Permanent rules for every phase. They add to earlier requirements and replace none of them.
Status per requirement: [ENGINEERING_COMPLIANCE_MATRIX.md](ENGINEERING_COMPLIANCE_MATRIX.md). When a module is finished: [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md).

## 1. How each principle applies here

| Principle | What it means in this code base |
|---|---|
| Modular Monolith, Separation of Concerns | One API process. A module owns its tables; others call its service, never its tables. Controllers translate HTTP, services hold rules, the database holds invariants |
| SOLID, Dependency Injection | Services receive their dependencies. Adapters exist only at real boundaries: payment, SMS, map, storage. No interface for a class with one implementation |
| DRY, Single Source of Truth | Prices, stock and permissions have one owner. The API contract is generated from code, frontends from the contract. Copies on orders are deliberate history, not duplication |
| KISS, YAGNI | A new dependency, table or abstraction needs a present use. Future needs go to a document |
| Clean Code, Strict TypeScript | `strict` and `noUncheckedIndexedAccess`; no `any`; lint warnings fail the build; comments say why |
| Defensive Programming | Every external value is parsed at the edge: request, environment, provider answer, Excel cell |
| Secure by Design, Defence in Depth | A rule that protects money or data is enforced in at least two places, one of them the database |
| Least Privilege | The runtime role gets only the rights its migration lists |
| Fail Secure, Graceful Degradation | Decided per route: [ERROR_HANDLING_POLICY.md](ERROR_HANDLING_POLICY.md) |
| Explicit State Management | States are listed in a CHECK, transitions in one table in code. No status is inferred from a missing value |
| Idempotency, ACID, Concurrency, Integrity | [CONCURRENCY_AND_IDEMPOTENCY.md](CONCURRENCY_AND_IDEMPOTENCY.md) |
| Observability | JSON logs with a request id; readiness; append-only audit and security logs |
| Failure Recovery | Restart, restore and reconciliation are tested, not assumed |
| Backward Compatibility | `/api/v1` only gains optional fields. Destructive migrations take two releases |

Architecture decisions with a cost are recorded in [adr/](adr/). A decision is changed by a new record, not by editing an old one.

## 2. Feature lifecycle sheet

Written **before** code, as `docs/modules/<module>.md`, and answered from the system's point of view, not only the happy path.

| Group | Questions |
|---|---|
| Life | How is it created, by whom, stored where? How is it read and changed, by whom? When does it expire? How is it disabled or deleted? |
| States | Which states exist? Which transitions are allowed, who triggers them, what happens to a forbidden one? |
| Trouble | What happens on an error, with parallel requests, on a repeated request, when the network drops, when the server stops half-way? How does it recover? |
| Proof | How is it tested? Which events are logged, and who looks at them? |

"Not applicable" is a valid answer when it gives a reason.

### Example: the rate-limit counter (Phase 1)

| Question | Answer |
|---|---|
| Created | By the first request in a window. Key: policy + IP (IPv6: /64) |
| Stored | Redis only. Losing it is acceptable: limits restart |
| States | Below the limit, above the limit, expired |
| Expires | After the window. Count and expiry are set in one script, so a counter without expiry cannot remain |
| Error | Redis down: browsing goes on, sensitive routes answer 503 |
| Parallel, repeated | Atomic script; every request counts once. 50 requests on two processes: exactly 20 passed |
| Server stops | The counter stays in Redis |
| Events | 429 in the request log; one warning per minute while Redis is down |

## 3. Operating rules for every phase

Each rule came from a real fault. The last column is what stops it from coming back.

| Rule | Meaning | Enforced by |
|---|---|---|
| CI failure integrity | A step that fails turns the job red. No `\|\| true`, no `continue-on-error`, no `x && ok` as a check, no pipe without `pipefail`. No test is removed, skipped or weakened to get a green run | `scripts/check-ci.mjs`, a canary in every job, `[gate-proof]` |
| Backup isolation | Tests never see real backups or the development database. They run in an environment of their own | `test-environment.ps1` |
| Safe resource cleanup | A script removes only what the same run created, by exact id, after checking place, marker, links and running programs. No wildcard. Backups are removed only on request (`backup -Prune`) | `run-scope.ps1`, `test-run-scope.ps1` |
| Privacy by design | Personal data is not collected, logged or sent without a need that is written down. Entries in the audit trail hold ids, not phone numbers | [DATA_RETENTION_POLICY.md](DATA_RETENTION_POLICY.md), review |
| Central log redaction | Every log line passes `common/redact.ts`. A new kind of secret or personal value is added there, with a test, before the code that handles it | `unit/redact.test.ts`, `security/http.test.ts` |
| Request traceability | Every request has an id from its first moment, in the answer and in exactly one request log line, also when it is refused. Jobs keep the id of the request that caused them | `security/http.test.ts`, `limits.test.ts` |
| Reproducible checks | Tools by digest or checksum, rules by commit. An update is a pull request of its own | `infra/semgrep`, [GIT_WORKFLOW.md](GIT_WORKFLOW.md) |
| Encrypted backups | No readable dump on a disk. The private key lies apart from the backups, never in Git | `infra/backup/check.sh`, `test-environment.ps1` |
| Sensitive jobs | A failed job that moves money, goods or messages starts again only by a person's decision | `jobs/failure.test.ts` |
| Test isolation | One run per test database. A test closes the workers and connections it opened. Tests share no counters, keys or accounts | `test/helpers/one-run.ts`, key prefix per app |
| Test stability | A test that fails sometimes is a fault to be explained, in the test, the code or a tool. A longer time limit or a retry is not an explanation | Repeated runs, recorded in the phase report |
| One heavy run at a time | On one PC, suites that start servers wait for each other. An overloaded PC reaches time limits that say nothing about the code. A failed check shows its last command, and its answer is kept. Fixed ports lie below 49152: above it Windows gives them to outgoing connections | `test-environment.ps1` |
| Branch governance, pull request review, quality gates | [GIT_WORKFLOW.md](GIT_WORKFLOW.md) | CI, ruleset when the GitHub plan allows it |
| Evidence-based phase closure | A phase is closed by the owner, on logs of runs of the exact commit. "Green" without reading the logs is not evidence | [DEFINITION_OF_DONE.md](DEFINITION_OF_DONE.md) |
