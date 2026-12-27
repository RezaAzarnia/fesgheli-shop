# 0005: Separate database roles
Accepted, 2026-12-26.

**Decision.** Per database: a migration role that owns the schema and a runtime role that owns nothing. Rights reach the runtime role through the group `fesgheli_runtime`, written in each migration. A read-only role makes backups. Development and test use different roles that cannot open each other's database.
**Why.** An injection or a bug in the API cannot drop a table, edit the audit log or read password hashes. A test run cannot reach development data.
**Enforced by** grants, `pg_hba.conf`, triggers for append-only tables, and the API itself: it refuses to start with a role that can change the schema or if it is given the migration URL.
**Cost.** Every migration must write its grants. A forgotten one fails loudly with "permission denied".
