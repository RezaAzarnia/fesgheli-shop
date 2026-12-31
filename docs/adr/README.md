# Architecture decision records

| # | Decision | Status |
|---|---|---|
| [0001](0001-modular-monolith.md) | Modular monolith on NestJS and PostgreSQL | Accepted |
| [0002](0002-prisma-7.md) | Prisma 7, not 8 | Accepted |
| [0003](0003-garnet-in-development.md) | Garnet in development, Redis in CI and production | Accepted |
| [0004](0004-background-jobs.md) | Background jobs on PostgreSQL with pg-boss | Accepted |
| [0005](0005-database-roles.md) | Separate database roles | Accepted |
| [0006](0006-opaque-sessions.md) | Opaque sessions, no JWT or refresh tokens | Accepted for Phase 2 |
| [0007](0007-standalone-packages.md) | Standalone packages, no npm workspaces yet | Accepted |
| [0008](0008-sms-abuse.md) | SMS budget: unconfirmed messages, puzzle, no outside CAPTCHA | Accepted |
| [0009](0009-encrypted-backups.md) | Backups encrypted with age, private key kept elsewhere | Accepted |
| [0010](0010-stock-kept-by-the-ledger.md) | Stock and price history kept by the database | Accepted after review |
| [0011](0011-product-images.md) | Product images made anew, stored behind an interface | Accepted after review |
| [0012](0012-excel.md) | Excel in and out, in two steps | Partly replaced by 0015 |
| [0013](0013-persian-search.md) | Persian search with PostgreSQL, without pg_trgm | Accepted after review |
| [0014](0014-counts-from-memory.md) | Counts of the shop's filters from memory, at most 30 seconds old | Accepted after review |
| [0015](0015-simple-excel-and-count.md) | Excel and counting in one request, without jobs | Accepted; the code is reviewed with package 6 |
| [0016](0016-second-factor-by-choice.md) | The second factor of staff is a choice | Accepted by the owner |
| [0017](0017-orders-and-payments.md) | Orders, reservations and the test gateway | Accepted within the approved plan; reviewed at the end of phase 4 |
| [0018](0018-daily-business.md) | Purchases, discounts, in-store sales, returns and reports | Accepted within the authorisation of the owner; reviewed at the end of phase 5 |
