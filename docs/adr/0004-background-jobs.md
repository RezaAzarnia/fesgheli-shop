# 0004: Background jobs in PostgreSQL instead of BullMQ
**Proposed**, 2026-12-26. Needs the owner's approval before Phase 2 or 4 builds the worker.

**Context.** The architecture named BullMQ. It cannot run on the chosen development server (ADR 0003), so jobs could only be tested in CI. The design already has an outbox table in PostgreSQL.
**Proposal.** A small worker takes due rows with `FOR UPDATE SKIP LOCKED`. Tested in Phase 1: 6 workers, 200 rows, each taken once.

| | PostgreSQL | BullMQ on Redis |
|---|---|---|
| Same transaction as the order | Yes | No: still needs an outbox |
| Local tests | Yes | No, with Garnet |
| Jobs after a Redis loss | Safe | Depends on persistence |
| Throughput | Hundreds per second, far above a shop's need | Thousands |
| Dashboard, flows, ready-made retry | We write a little code | Included |

**Cost.** We own about 150 lines: claim, retry with backoff, cleanup.
**If refused:** BullMQ needs a real Redis for development: WSL2, Docker or a remote server.
