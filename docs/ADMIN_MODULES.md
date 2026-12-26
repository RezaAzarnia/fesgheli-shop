# Admin modules

Separate application on its own subdomain. Prototype: `prototypes/admin-dashboard/index.html`.
All 22 modules are designed: 53 screens, clickable, at desktop and phone width. Data is invented and nothing is saved.

Surface rule: **page** for lists and long forms, **drawer** for one record without losing the list, **modal** only to confirm or for one to three fields.

| Group | Module (route) | Screens and actions | Release |
|---|---|---|---|
| | Dashboard `dashboard` | Order queue with oldest age, sales vs previous period, items needing attention, top products | 1 |
| Sell | Orders `orders` | Status tabs, filters, bulk labels, detail drawer, next step, cancel, notes | 1 |
| | Shipping `shipping` | Handover list, tracking codes, methods and rates | 1 |
| | Returns and exchanges `returns` | Full or partial return, size exchange, inspect, restock, refund | 1 |
| | Customers `customers` | List, orders, addresses, sessions, block; contact details masked | 1 |
| | In-store sale `pos` | Manual record of an in-store sale from shared stock | 1; full till with shifts and scanner 2 |
| Goods | Products `products` | List, create, edit, duplicate, archive, preview, Excel import with row errors, Excel export | 1 |
| | Variants `variants` | Colour × size grid for stock, price, SKU; bulk change with preview | 1 |
| | Categories and collections `categories` | Tree with order, collections: featured, new, best selling | 1 |
| | Inventory `inventory` | Levels, low stock, adjustment with a required reason, ledger | 1 |
| | Size guides `sizes` | Own columns and rows per product group | 1 |
| | Purchases and suppliers `purchases` | Supplier invoice, partial receipt, average landed cost | 1 |
| Money | Payments `payments` | Attempts, unknown results, refunds with approval, daily reconciliation | 1 |
| | Profit and expenses `finance` | Sales profit, basic expenses, price history | 1 |
| | Reports `reports` | Sales, products, stock, customers; Excel | 1 |
| Site | Content `content` | See below | 1 |
| | Discounts and festivals `coupons` | Coupon rules, limits, usage; scheduled festivals | 1 |
| | Reviews `reviews` | Moderation, reply | 1 |
| | Messages `marketing` | SMS templates, delivery log | 1; campaigns 2 |
| Manage | Staff and roles `staff` | Invite, suspend, MFA reset, permission matrix | 1 |
| | Security `security` | Audit trail with before and after, sign-ins, events; read only | 1 |
| | Settings `settings` | Store, order, returns, payment, holidays | 1 |

Also designed: sign-in with MFA, and the staff member's own account page.
Scope confirmed by the owner on 2026-12-26: purchases, landed cost, expenses, profit and manual in-store sales belong to release 1. The full till, full accounting, loyalty club and automated marketing come later.

## Content management

| Need | Where |
|---|---|
| Logo, contact details, social links | `content/identity` |
| Homepage banners, slider, order, on or off | `content` |
| Featured, new and best-selling products | Product row on the homepage, fed by a collection or an automatic rule |
| Festivals and discounts | `coupons/festivals` |
| Menus | `content/menus` |
| Store rules, buying guide, shipping, returns, static pages | `content/pages` |
| Size guide | `sizes` |
| Image library | `content/media` |
| Title patterns, descriptions, redirects | `content/seo`, plus fields on each product, category and page |

Homepage rules, chosen to stay far from a page builder:

- Nine section types: announcement, slider, age picker, categories, product row, two banners, product tabs, benefits, text with image.
- Slider, age picker and categories appear once. At most 12 sections and 5 slides.
- Staff choose content, source, dates, order and visibility. Colours, fonts and spacing are fixed by the design.
- Changes are a draft with a phone preview until published. Previous versions can be restored.
- Text is stored as structured content, never as raw HTML or script.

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

Each person has one role. The seven columns are starting points; the owner can edit them. The prototype matrix shows five of them.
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
