# Background jobs

Decision and alternatives: [ADR 0004](adr/0004-background-jobs.md). Code: `apps/api/src/jobs`. Tests: `apps/api/test/jobs`.

## 1. How it works

```mermaid
flowchart LR
  A[API: one transaction] -->|change + job| D[(PostgreSQL)]
  D -->|claim, heartbeat| W[Worker process]
  W -->|done| D
  W -->|failed: wait, retry| D
  D -->|retries used up| L[dead-letter queue]
  L -->|a person decides| D
```

| Property | How | Tested |
|---|---|---|
| Job exists only with its cause | `JobQueue.enqueue(tx, ...)` demands the transaction | Rollback leaves no job |
| One event, one job | Job id is computed from `dedupeKey`; the primary key refuses a second | 20 parallel requests |
| Parallel workers | Row locks with `SKIP LOCKED` | 3 workers, 150 jobs, each once |
| Retry | Delay doubles, at most one hour, limit per job | Yes |
| Given up | Copy in `dead-letter`, kept 30 days; the worker logs an error each minute and `health` fails | Yes |
| Too slow | `AbortSignal`, then counted as a failure | Yes |
| Worker killed | Heartbeat stops; another worker repeats the job as attempt 2 | Process killed during a job |
| Database connection lost | Reconnects | Yes |
| Planned stop | Finishes running jobs, up to 20 s | Yes |
| Later start, cancel, schedule | `startAfter`, `cancel`, `schedule` (Asia/Tehran) | Yes |
| Tracing | `requestId` of the cause in every log line | Yes |
| Secrets | Payload holds ids only; stored errors are cleaned and have no stack | Yes |
| Cleanup | Finished jobs after 7 days, unstarted after 14 | Library setting, not waited for |

A deduplicated id works while the job row exists (7 days). Lasting protection belongs to the business table, such as a unique `dedupe_key` on messages.

## 2. Rules for a new job

1. Define it with `defineJob` in the module, add it to `registry.ts` and a handler to `handlers.ts`. The worker does not start if a handler is missing.
2. The handler must be safe to repeat. An outside call follows [ERROR_HANDLING_POLICY.md](ERROR_HANDLING_POLICY.md): an unknown result is never retried blindly.
3. Fill in a row below before writing code.

## 3. Catalogue

| Job | Created when, by | Payload | Limit, retries | Safe to repeat because | Phase |
|---|---|---|---|---|---|
| `auth.cleanup` | Daily 03:30 by schedule | none | 600 s, 3 | Deletes only sessions that ended over 90 days ago, 1,000 at a time | 2, built |
| `reservation.expire` | Checkout, for +15 min | order id | 30 s, 5 | Locks the order and checks its state | 4, planned |
| `payment.recheck` | Unknown payment result | attempt id | 30 s, 8 | Asks the provider, writes once under a lock | 4, planned |
| `sms.send` | Order events | message id | 15 s, 3 | Message state; `UNKNOWN` is not resent | 4, planned |

OTP codes are **not** sent through the queue: a late code is useless, and the code must not be stored.

## 4. Operation

Two processes: `start` (API) and `start:worker`. `health` reports a dead worker and jobs that need a person. To run a failed job again, fix the cause and move it back with pg-boss `redrive`; the admin screen for this comes in Phase 5.
