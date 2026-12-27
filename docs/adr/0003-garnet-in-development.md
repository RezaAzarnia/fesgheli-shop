# 0003: Garnet in development, Redis in CI and production
Accepted by the owner, 2026-12-26.

**Context.** Docker and WSL2 are not wanted on the development PC for now. Redis has no official Windows build. The Memurai Developer licence (section 9) makes the user declare that they are not a citizen or resident of Iran, so it was not run.
**Decision.** Microsoft Garnet 2.2.15 (MIT) on `127.0.0.1:6381`, with a portable .NET 10 runtime beside it. **Garnet is not a full replacement for Redis.** The API uses ioredis and plain commands; no code mentions Garnet. CI runs the same contract tests on Redis 8.

**Measured on Garnet 2.2.15**

| Area | Result |
|---|---|
| Strings, expiry, hashes, lists, sorted sets | 35 of 35 probed commands work |
| MULTI, WATCH, DISCARD, Pub/Sub, EVALSHA | Work |
| Lua atomicity | **Off by default**: 2,000 parallel increments gave 1,758. With `LuaTransactionMode` on: 2,000 of 2,000. Our setup turns it on, and a test fails if it is off |
| Streams (`XADD` and the rest) | **Not supported** |
| BullMQ 6.9.2 | **Does not work: 0 of 12 features.** All its scripts need Streams |
| `COPY`, `WAIT`, keyspace notifications | Not supported |
| Lua `struct.pack('>I2')` | Gives a wrong result |
| First use of a database other than 0 | **Splits it** when several connections open it at the same moment: each sees only its own keys until a restart. Found 2026-12-26 through failing tests in a new environment, 3 of 3 times with 10 connections, never after one connection had opened it. `fesgheli.ps1` opens database 1 once before it reports Garnet as started. Database 0 is not affected; the API should use nothing else |
| Stability | After the BullMQ trial, `DBSIZE`, `KEYS` and `SAVE` stopped answering until a restart. No data was lost. The exact trigger was not isolated |

**BullMQ, removed on 2026-12-27.** Nothing used it: jobs run on PostgreSQL ([ADR 0004](0004-background-jobs.md)). On real Redis 11 of its 12 probes passed. The twelfth expected a job of a paused queue to be counted as `paused`; BullMQ 6 leaves it in `wait` and only marks the queue (its scripts `pause-7` and `addStandardJob-9`). The expectation was old, not Redis at fault. The probe of plain commands stays: `npm run probe:redis -- --strict` fails CI when one of its 60 checks fails on real Redis.

**Rule.** Use only what `apps/api/test/redis/contract.test.ts` covers. A new command is added there first.
**Risk.** Differences may remain. Only the CI run on real Redis removes it. It passes there since 2026-12-26.
