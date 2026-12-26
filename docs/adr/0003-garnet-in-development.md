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
| Stability | After the BullMQ trial, `DBSIZE`, `KEYS` and `SAVE` stopped answering until a restart. No data was lost. The exact trigger was not isolated |

**Rule.** Use only what `apps/api/test/redis/contract.test.ts` covers. A new command is added there first.
**Risk.** Differences may remain. Only the CI run on real Redis removes it, and that has not happened yet.
