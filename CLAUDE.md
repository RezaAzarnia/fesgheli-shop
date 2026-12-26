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

**Limits**
- Work in phases; stop at the end of a phase and wait for the owner. Merging into master and pushing need approval. Never force-push. No secrets or real customer data in Git, logs or output.
- RADIN, another project, runs PostgreSQL on port 5433 of this PC. Never touch its files, processes, roles or databases. Never stop processes by name.
- Source: D:\FESGHELI\fesgheli-shop. Runtime: D:\fesgheli-dev. Commands: docs/LOCAL_DEVELOPMENT.md. Drive C is nearly full: caches and temporary files go to D.
- prototypes/ stays separate from front/; approved designs are not overwritten.
- Reports to the owner are in Persian and separate done, tested, independently verified and untested.
