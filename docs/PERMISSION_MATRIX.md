# Permission matrix

Made from `apps/api/src/access/permissions.ts`; a test fails if this file differs. To renew it: `UPDATE_DOCS=1 npm run test:unit` in `apps/api`.
These are the starting rights. The owner can change them in the panel, except the ones marked "owner only".

🔒 also needs a proof of identity (password, or code where the second factor is on) from the last 10 minutes when something is changed. Everything not marked is refused.
A right in this table is only a name until its module exists: today only `staff.manage`, `roles.manage`, `customers.manage`, `audit.read`, `catalog.read`, `catalog.write`, `catalog.publish`, `prices.write`, `costs.read` and `costs.write` have routes.

| Permission | Kind | Allows | owner | manager | catalog | warehouse | support | finance | content | auditor |
|---|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `dashboard.read` | View | Dashboard numbers | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| `catalog.read` | View | Products, variants, categories | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| `catalog.write` | Create, update | Products, variants, categories, media | ✔ | ✔ | ✔ |  |  |  |  |  |
| `catalog.publish` | Approve | Publish and archive products | ✔ | ✔ | ✔ |  |  |  |  |  |
| `catalog.import` | Import | Products from Excel | ✔ | ✔ | ✔ |  |  |  |  |  |
| `prices.write` | Update | Selling prices | ✔ | ✔ | ✔ |  |  |  |  |  |
| `costs.read` | View | Buying price and profit | ✔ |  |  |  |  | ✔ |  |  |
| `costs.write` | Update | Buying prices | ✔ |  |  |  |  | ✔ |  |  |
| `inventory.read` | View | Stock and its history | ✔ | ✔ | ✔ | ✔ | ✔ |  |  | ✔ |
| `inventory.adjust` | Update | Correct stock with a reason | ✔ | ✔ |  | ✔ |  |  |  |  |
| `purchases.manage` | Manage | Suppliers, purchases, goods receipt | ✔ | ✔ |  | ✔ |  | ✔ |  |  |
| `orders.read` | View | Orders | ✔ | ✔ |  | ✔ | ✔ | ✔ |  | ✔ |
| `orders.create` | Create | Record an in-store sale | ✔ | ✔ |  | ✔ | ✔ |  |  |  |
| `orders.fulfil` | Update | Prepare and ship | ✔ | ✔ |  | ✔ |  |  |  |  |
| `orders.cancel` | Cancel | Cancel an order | ✔ | ✔ |  |  | ✔ |  |  |  |
| `orders.export` 🔒 | Export | Orders to Excel | ✔ | ✔ |  |  |  | ✔ |  |  |
| `customers.read` | View | Customers, contact details masked | ✔ | ✔ |  |  | ✔ |  |  | ✔ |
| `customers.pii` | View | Full phone and address | ✔ | ✔ |  | ✔ | ✔ |  |  |  |
| `customers.manage` | Update | Block, unblock, end sessions | ✔ | ✔ |  |  |  |  |  |  |
| `customers.export` 🔒 | Export | Customer list | ✔ |  |  |  |  |  |  |  |
| `returns.manage` | Approve, reject | Returns and exchanges | ✔ | ✔ |  |  | ✔ |  |  |  |
| `payments.read` | View | Payments and reconciliation | ✔ | ✔ |  |  | ✔ | ✔ |  | ✔ |
| `refunds.request` | Create | Ask for a refund | ✔ | ✔ |  |  | ✔ | ✔ |  |  |
| `refunds.approve` 🔒 | Refund | Approve a refund asked for by someone else | ✔ |  |  |  |  | ✔ |  |  |
| `expenses.manage` | Manage | Expenses | ✔ |  |  |  |  | ✔ |  |  |
| `reports.read` | View | Sales, stock and customer reports | ✔ | ✔ |  |  |  | ✔ |  | ✔ |
| `reports.export` 🔒 | Export | Reports to Excel | ✔ | ✔ |  |  |  | ✔ |  |  |
| `coupons.manage` | Manage | Coupons and festivals | ✔ | ✔ |  |  |  |  | ✔ |  |
| `content.write` | Create, update | Drafts of pages and homepage | ✔ | ✔ |  |  |  |  | ✔ |  |
| `content.publish` | Approve, restore | Publish and roll back content | ✔ | ✔ |  |  |  |  | ✔ |  |
| `reviews.moderate` | Approve, reject | Reviews | ✔ | ✔ |  |  | ✔ |  | ✔ |  |
| `messages.manage` | Manage | SMS texts and delivery log | ✔ | ✔ |  |  |  |  | ✔ |  |
| `staff.manage` 🔒 (owner only) | Manage | Invite, change role, suspend, reset access | ✔ |  |  |  |  |  |  |  |
| `roles.manage` 🔒 (owner only) | Manage | What each role may do | ✔ |  |  |  |  |  |  |  |
| `settings.write` 🔒 | Update | Store settings | ✔ |  |  |  |  |  |  |  |
| `audit.read` | View | Audit trail and security events | ✔ | ✔ |  |  |  |  |  | ✔ |

Delete exists for nobody: things are archived, voided or suspended. Customers are not in this table; they reach only their own data.
