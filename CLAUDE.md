# FESGHELI SHOP: working rules

- Permanent standards for every phase: docs/ENGINEERING_STANDARDS.md. Before a module: its lifecycle sheet. Before calling it done: docs/DEFINITION_OF_DONE.md, docs/SECURITY_ENGINEERING_CHECKLIST.md and docs/ENGINEERING_COMPLIANCE_MATRIX.md with real evidence.
- Work in phases (docs/DEVELOPMENT_ROADMAP.md). Stop at the end of a phase and wait for the owner's approval.
- Never push, publish or force-push without approval. No secrets or real customer data in Git, logs or output.
- Another project, RADIN, runs PostgreSQL on port 5433 on this PC. Never touch its files, processes, roles or databases. Never stop processes by name.
- Runtime lives in D:\fesgheli-dev; commands in docs/LOCAL_DEVELOPMENT.md. Drive C is nearly full: caches and temp go to D.
- Garnet is not Redis: use only commands covered by apps/api/test/redis/contract.test.ts. No Streams, no BullMQ (docs/adr).
- prototypes/ stays separate from front/; approved designs are not overwritten.
- Reports to the owner are in Persian and separate done, tested and untested.
