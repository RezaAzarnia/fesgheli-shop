# 0001: Modular monolith on NestJS and PostgreSQL
Accepted, 2026-12-26.

**Context.** One shop, one small team, money and stock that must change together.
**Decision.** One API process with modules that own their tables; PostgreSQL is the only source of truth.
**Why.** An order, its stock and its payment fit in one ACID transaction. Separate services would replace it with distributed consistency and more operations work.
**Cost.** Modules can become tangled. Rule: a module never reads another module's tables.
**Reconsider** when one part needs a different scale or a separate team.
