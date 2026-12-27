# 0004: Background jobs on PostgreSQL with pg-boss
Accepted by the owner in principle, 2026-12-26; library chosen after a trial the same day.

**Context.** BullMQ needs Redis Streams, which Garnet does not have ([ADR 0003](0003-garnet-in-development.md)). Jobs must exist exactly when the change that causes them exists.

| | **pg-boss 12.43** | Graphile Worker 0.18 | Own outbox and worker |
|---|---|---|---|
| Licence, latest release | MIT, 17 Dec 2026 | MIT, 2 Dec 2026 | n/a |
| Weekly downloads | 6.7 million | 1.5 million | n/a |
| PostgreSQL, Node | 13+, 22.12+ | 12+, 22.18+ | any |
| PostgreSQL 18, Windows | **Tested here** | Not tested | Pattern tested |
| Job inside our Prisma transaction | Built in | By SQL; `add_job` needs owner rights or a wrapper | Yes |
| Killed worker | Heartbeat: noticed in about a minute | Job stays locked for **at least 4 hours** | We write it |
| Dead letter queue | Built in | Not documented | We write it |
| Time limit per job | Built in | Not documented | We write it |
| Separate migration role | Documented and tested | Expects the database owner | Yes |
| Retry, delay, schedule, cancel, cleanup | Built in | Built in | We write it |

**Decision.** pg-boss. The two documented gaps of Graphile Worker (4-hour lock, owner rights) conflict with our recovery and least-privilege rules. An own engine would be code to maintain for no gain.
**Consequence.** The table `outbox_events` was dropped: `send` inside the transaction *is* the outbox.
**Risks.** pg-boss had SQL-injection advisories in December 2026, fixed before our version. Queue names and options never come from users, the runtime role cannot change queue tables, and `npm audit` runs in CI.
**Limit.** Delivery is at least once. **Exactly once is not claimed**: handlers must be safe to repeat.
