# Requirements traceability

Each requirement of the owner's phase message, where it is built and what proves it. Status words: [ENGINEERING_COMPLIANCE_MATRIX.md](ENGINEERING_COMPLIANCE_MATRIX.md).
"External" means it needs GitHub, Docker or a provider that this PC does not have.

## Phase 1.1

| ID | Requirement | Where | Proof | Status |
|---|---|---|---|---|
| P1.1-01 | Checkpoint before the work, Phase 1 marked as locally verified | Tag `checkpoint/phase-1`, [roadmap](DEVELOPMENT_ROADMAP.md) | `git tag` | Tested |
| P1.1-02 | Repository on drive D | `D:\FESGHELI\fesgheli-shop` | 1090 of 1090 files equal by hash, `git fsck` clean, all tests from the new place | Tested |
| P1.1-04 | Choose a job queue by comparison and tests | [ADR 0004](adr/0004-background-jobs.md) | Trial of three options | Tested |
| P1.1-05 | Job engineering: retry, timeout, dead letters, duplicates, shutdown, crash | `src/jobs`, [document](BACKGROUND_JOB_ARCHITECTURE.md) | `test/jobs`, 15 tests | Tested |
| P1.1-06 | Garnet only for what is proven, defined outage behaviour | [ADR 0003](adr/0003-garnet-in-development.md) | `test/redis`, 19 tests; `limits.test.ts` | Tested |
| P1.1-06b | Same tests on real Redis | `ci.yml` | Passed in CI run 2 on `aaa1afe` | Independently Verified |
| P1.1-07 | Private repository, secret and history scan, real CI run | `ci.yml`, `check-secrets.mjs` | Repository is private; scans clean; CI ran once, its gate was corrected afterwards | Partially Implemented, external |
| P1.1-08 | Docker build and compose start tested | `Dockerfile`, `infra/docker` | Passed in CI run 2 on `aaa1afe` | Independently Verified |
| P1.1-09 | Backup and disaster recovery policy | [Document](BACKUP_AND_DISASTER_RECOVERY.md) | Local restore tested | Partially Implemented, decision D-22 |
| P1.1-10 | Old map server assessed and isolated | `back/server.mjs` | Crash reproduced, then fixed; nothing uses it | Tested, decision D-21 |
| P1.1-11 | Permanent rules for agents | `CLAUDE.md`, `AGENTS.md` | Files | Implemented |
| P1.1-13 | Quality gate, independent review | [Report](PHASE_1_1_REPORT_FA.md) | Review by a second agent without the author's notes | Tested |
