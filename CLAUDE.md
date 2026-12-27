# FESGHELI SHOP: permanent working rules

**Before code**
1. Read the requirement (docs/REQUIREMENTS_TRACEABILITY_MATRIX.md) and the existing design (docs/TARGET_ARCHITECTURE.md, docs/adr/). An approved decision changes only by a new ADR.
2. Write or update the module's lifecycle sheet (docs/ENGINEERING_STANDARDS.md, section 2): states, forbidden transitions, access, errors, parallel and repeated requests, data life, acceptance criteria, tests.

**While coding**
- The server decides identity, permission, price, stock and payment. Deny by default: every route declares its access rule.
- Money, stock and identity rules are also database constraints. Migrations write their own grants.
- Jobs: docs/BACKGROUND_JOB_ARCHITECTURE.md. Outside calls and errors: docs/ERROR_HANDLING_POLICY.md. No outside call inside a transaction.
- Garnet is not Redis: use only what apps/api/test/redis/contract.test.ts covers.
- No layer, table or dependency without a present use.

**Before "done"**
- docs/DEFINITION_OF_DONE.md and docs/SECURITY_ENGINEERING_CHECKLIST.md, real test runs, updated matrices with evidence and remaining risk. Never report a test that did not run.
- Every change reaches master through a pull request: docs/GIT_WORKFLOW.md.

**Always** (docs/ENGINEERING_STANDARDS.md, section 3)
- A failure must be visible: no hidden exit code in CI or scripts, no test skipped, weakened or given more time to get a green run. A test that fails sometimes gets its cause explained.
- A script deletes only what its own run created, by exact id, never by wildcard. Tests never touch real backups or the development database: infra/windows/test-environment.ps1.
- Every request has an id from its first moment, refused ones too. Logs pass common/redact.ts; new secrets and personal values are added there with a test.
- Backups are encrypted; their private key never lies beside them, in Git or in a log. A job that moves money, goods or messages gets `afterFailure: 'person'`.
- Forwarded addresses are believed only from TRUSTED_PROXIES. Every way to send an SMS goes through the budget in `otp.service.ts` (ADR 0008).
- A phase closes on evidence for the exact commit, after an independent review, by the owner.

**Limits**
- Work in phases; stop at the end of a phase and wait for the owner. Merging into master and pushing need approval. Never force-push. No secrets or real customer data in Git, logs or output.
- RADIN, another project, runs PostgreSQL on port 5433 of this PC. Never touch its files, processes, roles or databases. Never stop processes by name.
- Files in D:\fesgheli-dev\config are never printed, not even filtered: `fesgheli.ps1 settings` lists the names. A value that was shown is changed at once.
- Source: D:\FESGHELI\fesgheli-shop. Runtime: D:\fesgheli-dev. Commands: docs/LOCAL_DEVELOPMENT.md. Drive C is nearly full: caches and temporary files go to D.
- prototypes/ stays separate from front/; approved designs are not overwritten.
- Reports to the owner are in Persian and separate done, tested, independently verified and untested.
