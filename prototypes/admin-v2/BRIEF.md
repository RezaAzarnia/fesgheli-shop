# Brief: three designs of the admin panel

FESGHELI sells children's clothes (0 to 3 years) in Iran. The owner refused the first panel design: old-looking, long sidebar, equal cards, a brown page. They want a panel they like to open every morning, on a level with Shopify, Linear and Stripe, copied from none. Three really different answers; the owner picks one. Different means other navigation, other page structure and other ways of working, not other colours.

Users: the owner (a few seconds to know how the shop is doing), one person for products, one for stock, one for orders. Persian, right to left, often on a phone in the storeroom.

## Fixed for all three

- Light, white ground. Brand: terracotta `#9B513D` and quiet relatives of it; it is an accent, never the page. No dark or heavy surfaces, no extreme gradients, no giant cards, no clutter.
- Vazirmatn (`../../assets/fonts.css`), one icon family drawn as inline SVG (one stroke width), body text 13 to 14 px, clear steps between sizes, Persian digits, money in toman with separators.
- Fully RTL with logical properties. Arrows and progress run right to left; charts say on the axis which way time runs.
- Three widths: 1440, 820, 390. On the phone every page works with one hand; tables become lists, not squeezed tables.
- Plain HTML, CSS and JavaScript, opens from `file://` by double click: classic scripts, no modules, no fetch, no network, no library. Hash routes, one per page, so a page can be linked.
- Data only from `../shared/products.js` then `../shared/demo-data.js` (`window.DEMO`, read its comments). Do not invent other figures: derive them. A small, always visible mark says «داده‌ی نمایشی». Changes made by clicking live in memory only.
- Motion short (120 to 220 ms) and useful; `prefers-reduced-motion` respected. Keyboard: visible focus, Escape closes, focus returns. Text contrast at least 4.5:1. Every control has a name. A screen has one `h1`.
- Interface words: plain Persian verbs that say what happens. No invented claims beyond product names.

## Dashboard: everything is there, in a few seconds

Sales today, sales this month, number of orders, profit and margin, customers, average order, orders waiting, ready to send, low stock, out of stock, best sellers (with photos), sales trend, income against cost, categories, latest orders, alerts, quick product and order. Rank them: what needs a hand now, how it goes, details. Mix figures, charts, table, photos and work queues; never a grid of equal cards.

## Pages, each with a real layout (closely related lists may share a page with tabs)

**Phase 3, worked out fully:** sign-in with second step, dashboard, products list, new product, edit product, categories (two-level tree, order, hide), collections (manual, automatic with rules and live preview), brands, colours, sizes and size systems, size guide, attributes, images, stock, stock movements, stocktaking, Excel import and export.

**Later phases, design level with a quiet mark «فاز بعد»:** orders and one order, customers, discounts, shipping, returns, suppliers, purchases, expenses, financial reports, sales reports, users and access, shop settings.

**Products list, the best page of the panel:** photo, publication state, price, stock, colours, sizes, quick search, advanced filters with removable chips, saved views (all, out of stock, low stock, draft), sorting, selection with a bulk bar (publish, archive, change price, category), quick edit without leaving the list, context menu, Excel in and out.

**Product form:** simple, in steps or clear sections, showing what is still missing before publishing. Tap colours, tap sizes, and the variants appear by themselves; one price for all with exceptions; SKU made automatically. Buying price is marked as seen only by owner and finance.

**Rules of the shop the design must show:** stock is never typed over, it is corrected with an amount and a reason; a movement cannot be deleted; products are archived, not deleted; Excel import shows a preview with row errors and changes nothing before confirmation; a count shows differences before it is applied; a slug and a colour code cannot be changed later.

**Navigation:** a short grouped and collapsible main navigation, global search with Ctrl K that finds pages, products and orders and runs actions, quick actions, breadcrumb, tabs, modal, drawer, context menu, bulk actions. Daily work must not need jumping between pages.
