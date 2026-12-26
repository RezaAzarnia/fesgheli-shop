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
