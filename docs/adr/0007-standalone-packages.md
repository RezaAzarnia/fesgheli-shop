# 0007: Standalone packages, no npm workspaces yet
Accepted, 2026-12-26. Changes the plan in TARGET_ARCHITECTURE.md.

**Context.** Workspaces would move the storefront's lock file and `node_modules` to the root, although Phase 1 must not disturb the storefront, and nothing is shared yet.
**Decision.** `apps/api` has its own `package.json` and lock file; `front/` stays as it is.
**Reconsider** in Phase 5, when the admin and the storefront share a generated API client.
