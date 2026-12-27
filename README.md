# Fesgheli, فسقلی

Online shop for baby and children's clothing: Persian, right to left, prices in toman.

**State, 2026-12-27:** the storefront is a complete demo with fixed data. The backend has sign-in, permissions and its base. Products, stock, orders and payment are not built yet. Measured: [docs/ECOMMERCE_AUDIT_FA.md](docs/ECOMMERCE_AUDIT_FA.md).

| Folder | What it is |
|---|---|
| `apps/api` | Backend: NestJS API and worker, PostgreSQL schema and migrations, their tests |
| `front` | Storefront: React, with browser tests in `front/e2e` |
| `infra` | Windows development environment, Docker, backup, security scan |
| `scripts` | Checks of secrets and of the CI file |
| `docs` | Documents: start at [docs/README.md](docs/README.md) |
| `prototypes` | Approved and proposed designs, as pages with invented data. Not part of the product |
| `back` | Old map proxy, removed in Phase 4 |

To come: `apps/admin` (admin panel) and `packages/api-client`.

Daily commands: [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md). Databases, backups, keys, uploads and logs live in `D:\fesgheli-dev`, never in this repository. Rules for work: [CLAUDE.md](CLAUDE.md).
