# Admin modules

Separate application on its own subdomain. Prototype: `prototypes/admin-dashboard/index.html`. Screens marked ◆ are clickable there; the rest are placeholders.

Surface rule: **page** for lists and long forms, **drawer** for looking at one record without losing the list, **modal** only to confirm or for one to three fields.

| # | Module | Main screens and actions | Surface | Phase |
|---|---|---|---|---|
| 1 | Dashboard ◆ | Order queue by stage with oldest age, sales vs previous period, items needing attention, recent orders, top products | Page | 5 |
| 2 | Products | List, edit with autosaved draft, preview, publish, archive, duplicate, CSV import | Pages | 5 |
| 3 | Variants ◆ | Colour × size grid for stock, price, SKU, active; bulk change with a preview | Page | 5 |
| 4 | Categories and collections | Tree with reorder (drag or buttons), scheduled collections | Page + drawer | 5 |
| 5 | Inventory | Levels, low stock, receipt, adjustment with a required reason, ledger | Page + drawer | 5 |
| 6 | Orders ◆ | Status tabs, filters, bulk label printing, detail, next-step button, cancel, notes | Page + drawer | 5 |
| 7 | Customers | List, order history, addresses, sessions, block; contact details masked | Page | 5 |
| 8 | Payments and finance | Attempts, unknown results, re-check, refunds with approval, daily reconciliation | Page + drawer | 5 |
| 9 | Coupons | Rules, limits, schedule, usage | Page + drawer | 5 |
| 10 | Shipping | Methods, rates by province, slots and holidays, handover list, tracking codes | Pages | 5 |
| 11 | Returns and exchanges | Request, approve, receive, inspect, restock, refund or exchange | Page + drawer | 5 |
| 12 | Content | Homepage sections, banners, static pages, FAQ, menus, contact and social links, SEO; draft, preview, schedule, publish, roll back | Pages | 5 |
| 13 | Reviews | Moderation queue, reply | Page | 5 |
| 14 | Marketing and notifications | SMS templates, delivery log, campaigns to consenting customers | Pages | 5, campaigns after launch |
| 15 | Reports | Sales, products, stock value, customers, coupons; CSV | Pages | 5 |
| 16 | Users, roles, permissions | Invite, suspend, MFA reset, role matrix | Pages | 2 (basic), 5 |
| 17 | Security and audit | Audit trail with before and after, sign-ins, security events; read only | Page | 2 (data), 5 (screen) |
| 18 | Store settings | Seller details, shipping threshold, payment methods, legal text versions, holidays | Pages | 5 |

## Proposed roles

| Permission area | Owner | Manager | Catalogue | Warehouse | Support | Finance | Content |
|---|---|---|---|---|---|---|---|
| Products, variants, prices | ✔ | ✔ | ✔ | read | read | read | read |
| Publish products | ✔ | ✔ | ✔ | | | | |
| Stock adjustment | ✔ | ✔ | | ✔ | | | |
| Orders: fulfil | ✔ | ✔ | | ✔ | | | |
| Orders: cancel | ✔ | ✔ | | | ✔ | | |
| Full customer contact details | ✔ | ✔ | | on open orders | ✔ | | |
| Payments | ✔ | read | | | read | ✔ | |
| Refund: request | ✔ | ✔ | | | ✔ | ✔ | |
| Refund: approve | ✔ | | | | | ✔ | |
| Coupons | ✔ | ✔ | | | read | read | |
| Content and reviews | ✔ | ✔ | | | reviews | | ✔ |
| Reports | ✔ | ✔ | | stock | | ✔ | |
| Staff, roles, settings | ✔ | | | | | | |
| Audit and security | ✔ | read | | | | | |

Hiding a menu item is only a convenience. The server checks every request.

## Rules for all modules

- Destructive or financial actions ask for confirmation naming the record and effect; the most sensitive ones ask for MFA again.
- Every write is audited: who, when, from where, before and after.
- Revealing a masked phone or exporting customers is a separate permission and is audited.
- Every list has loading, empty, no-result and error states, and keeps its filters in the URL.
- Bulk actions report per-row results; partial failure is shown, not hidden.

## Dashboard metric definitions

| Metric | Definition |
|---|---|
| Net sales | Verified payments minus completed refunds, by Tehran business day |
| Paid orders | Orders whose first successful payment is in the period |
| Average order | Net sales ÷ paid orders |
| New customers | Customers whose first paid order is in the period |
| Low stock | `on_hand − reserved ≤ threshold`, active variants of published products |
| Late order | Paid but not handed over after the configured limit (24 h proposed) |
