# 0002: Prisma 7, not 8
Accepted, 2026-12-26.

**Context.** npm marks Prisma 8.0.1 as latest, but its documentation still calls PostgreSQL support a release candidate and Prisma 7 the generally available version. Version 7 lists PostgreSQL 18 as supported.
**Decision.** Prisma 7.10.1 with `@prisma/adapter-pg`, PostgreSQL 18.7. Tables, constraints, triggers and grants are written as SQL; a test compares them with `schema.prisma`.
**Cost.** The Prisma command-line tool pulls in `effect` and `mysql2` versions with known vulnerabilities. They are not used by the running API. `overrides` pins fixed versions; `npm audit` is clean and migrations were tested with them.
**Reconsider** when Prisma 8 declares PostgreSQL stable.
