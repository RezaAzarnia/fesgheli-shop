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
| Given up | Copy in `dead-letter`, kept until a person decides, at most a year; the worker logs an error each minute and `health` fails | Yes |
| Too slow | `AbortSignal`, then counted as a failure | Yes |
| Worker killed | Heartbeat stops; another worker repeats the job as attempt 2 | Process killed during a job |
| Database connection lost | Reconnects | Yes |
| Planned stop | Finishes running jobs, up to 20 s | Yes |
| Later start, cancel, schedule | `startAfter`, `cancel`, `schedule` (Asia/Tehran) | Yes |
| Tracing | `requestId` of the cause in every log line | Yes |
| Secrets | Payload holds ids only; stored errors are cleaned and have no stack | Yes |
| The same event after that | `afterFailure`, section 5 | 20 parallel requests, rollback, two people at once |
| Nobody runs a queue | An error line each minute once a job is an hour late | A queue without a worker |
| Cleanup | Finished jobs after 7 days, unstarted after 14 (`person`: both 365) | Library setting, not waited for |

A deduplicated id works while the job row exists. Lasting protection belongs to the business table, such as a unique `dedupe_key` on messages.

## 2. Rules for a new job

1. Define it with `defineJob` in the module, add it to `registry.ts` and a handler to `handlers.ts`. The worker does not start if a handler is missing.
2. The handler must be safe to repeat. An outside call follows [ERROR_HANDLING_POLICY.md](ERROR_HANDLING_POLICY.md): an unknown result is never retried blindly.
3. Choose `afterFailure`, and with `decidedBy` the permission that a person needs to decide about a failed one. Work that moves money, goods or messages takes `person`, and `retryLimit: 0` unless its handler first asks the provider what happened.
4. Look at the `outcome` of `enqueue`: `held` means that the work will not happen by itself.
5. Fill in a row below before writing code.

## 3. Catalogue

| Job | Created when, by | Payload | Limit, retries | After failure | Safe to repeat because | Phase |
|---|---|---|---|---|---|---|
| `auth.cleanup` | Daily 03:30 by schedule | none | 600 s, 3 | again | Deletes only sessions that ended over 90 days ago, 1,000 at a time | 2, built |
| `media.process` | An upload | media id | 180 s, 4 | again | Writes the same files under the same names; the state changes once | 3, built |
| `media.cleanup` | Daily 04:00 by schedule | none | 1,800 s, 3 | again | Deletes only what nothing uses for a day; the rows go last | 3, built |
| `inventory.check` | Daily 04:30 by schedule | none | see [sheet](modules/inventory.md) | person | Only compares | 3, built |
| `reservation.expire` | Checkout, for +15 min | order id | 30 s, 5 | again | Locks the order and checks its state | 4, planned |
| `payment.recheck` | Unknown payment result | attempt id | 30 s, 8 | person | Asks the provider, writes once under a lock | 4, planned |
| `sms.send` | Order events | message id | 15 s, 3 | person | Message state; `UNKNOWN` is not resent | 5, planned (D-43) |

OTP codes are **not** sent through the queue: a late code is useless, and the code must not be stored.

## 4. Operation

Two processes: `start` (API) and `start:worker`. `health` reports a dead worker and jobs that need a person. The admin screen for failed jobs comes in Phase 5.

## 5. A job that has failed for good

Its id stays taken, so the same event cannot simply create it again. What then happens depends on the kind of job:

| `afterFailure` | A new request for the same event | Id kept |
|---|---|---|
| `again` | Replaces the failed job, once | 7 days |
| `person` | `held`, an error line, nothing runs | 365 days |

The list also shows `person` jobs that were cancelled. A person decides on the server, in `apps/api` with the API's environment:

```
node dist/jobs/repair-cli.js list
node dist/jobs/repair-cli.js retry <job> <id> --by you@example.com --reason "..." [--checked]
node dist/jobs/repair-cli.js close <job> <id> --by you@example.com --reason "..."
```

`retry` gives one more attempt under the same id. For `person` it demands `--checked`: you made sure, for example at the bank, that the work did not happen. `close` ends the alarm and keeps the event blocked. Both check the permission of the person named with `--by` and write an audit entry. Who types the command is not proven: access to the server is. **Do not use pg-boss `redrive`**: it gives the job a new id, and the event could run twice.
