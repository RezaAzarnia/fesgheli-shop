# Data lifecycle policy

How data is born, changes and ends. How long it stays, and privacy: [DATA_RETENTION_POLICY.md](DATA_RETENTION_POLICY.md).

## 1. Column rules

| Column | Used when | Not used when |
|---|---|---|
| Primary key | Always. UUID for entities, `bigint identity` for logs, natural key for fixed lists | |
| `created_at` | The moment matters to staff, customers or cleanup | Pure link tables, reference lists |
| `updated_at` | A stuck state must be found, or a stale copy detected: payments, refunds, returns, shipments, purchases, products, variants | Elsewhere `audit_logs` says who, when and what |
| `expires_at` | Sessions, reservations, one-time files, messages that become useless | |
| `deleted_at` | **Nowhere.** Things that must stay visible in history have a status (`ARCHIVED`, `SUSPENDED`, `VOIDED`) | |
| `created_by` | Money, stock, content and staff actions | Customer actions: the customer is already on the row |
| `version` | Two people can edit the same record: a stale save gets 409 | Append-only rows |

Checked against all 60 tables of that time on 2026-12-26 with `check-schema.mjs --audit`: every table has a primary key. 25 indexes on foreign keys, 6 `updated_at` columns, the end reason of sessions and the retry columns of messages were missing and were added to the draft.
Foreign keys without an index are listed by the same command. They are "who did it" columns or point to small lists, and rows there are not deleted.

## 2. Life of each kind of data

| Data | Created by | Changed by | End of life |
|---|---|---|---|
| Customer | First successful OTP | Customer; staff with permission | Closed account: personal fields anonymised, orders stay |
| Customer session | Sign-in | Activity only | Expiry or revocation, then deleted |
| Staff account | Invitation by an owner | Owner | Suspended, never deleted |
| Product, variant | Catalogue staff | Catalogue staff | Archived. Deleted only if never sold |
| Price history, stock ledger | System, in the same transaction as the change | Nobody | None |
| Cart | First item | Its owner | Guest 30 days, customer 180 days without activity |
| Order, item, payment, refund | Checkout or staff | Status only; money and address are frozen by a trigger | None |
| Stock reservation | Checkout | System | 15 minutes, then released |
| Purchase, expense | Staff | Staff until received; an expense is voided, not deleted | None |
| Content version | Staff | Drafts only | Older than the last 20 published |
| Message (SMS) | System | Delivery status | Text and phone removed first |
| Background job | Same transaction as its cause | Worker | Done, or in the dead-letter queue |
| Audit log | System | Nobody (trigger and grants) | By a maintenance role only |
| Security event | System | Nobody | Same |
| Excel import and export files | Staff | System | Deleted |
| Backups | Script, encrypted | Nobody | Oldest removed, only with `-Prune` |

Cleanup is a scheduled job per row above, built with its module, run in small batches, and logged with counts.

## 3. Migrations

- Forward only, reviewed SQL, run by the migration role. The API cannot change the schema.
- Each phase migrates its own tables. Removing or renaming takes two releases: add and copy, then remove.
- Before a production migration: a backup and a rehearsal on a restored copy.
- An index on a large live table is created `CONCURRENTLY`, in its own migration.
- No down-migrations: they are rarely tested and lose data. Recovery is a new migration or a restore.
