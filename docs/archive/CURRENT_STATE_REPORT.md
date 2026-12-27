# Current state report

Summary for planning. Evidence and finding IDs (S-, F-) are in [PROJECT_AUDIT.md](PROJECT_AUDIT.md).

**In one sentence:** the project is a polished, working storefront demo with no commerce behind it.

## Capability status

| Capability | State today | Needed |
|---|---|---|
| Storefront pages | Built, 3 themes, responsive | Keep; targeted improvements |
| Catalogue | 35 hardcoded products | Products, variants, media and categories from the API |
| Search, filter, sort | In the browser, over the full list | Server-side, paginated |
| Inventory | None | Stock per variant, reservations, movement ledger |
| Cart, wishlist | Browser storage | Server cart (guest and signed-in), merged on login |
| Login | Simulated (S-01, S-02) | OTP, server sessions, revocation |
| Addresses, map | Form in browser storage; Neshan works in dev only (F-02) | API, all provinces and cities, production Neshan module |
| Checkout, orders | Simulated in the browser (S-05) | Server pricing, state machine, snapshots |
| Payment, refunds | Simulated (S-03, S-04) | Provider adapter, server verification, reconciliation |
| Shipping | Fixed 42,000 toman, free over 800,000 | Methods, rates, slots, tracking |
| Coupons | 2 codes in the bundle (S-07) | Server rules and limits |
| Returns, reviews, notifications | Missing (reviews are invented) | New modules |
| Content | Hardcoded in components | CMS with draft and publish |
| FAQ, size guide, shipping, returns, terms, privacy | Missing; links go to the contact page | 6 pages plus owner-approved text |
| Admin, RBAC, audit log | Missing | New application |
| Database, Redis, queue, media storage | Missing | New |
| CI, Docker, backup, monitoring | Missing | New |

## Browser-side persistence to retire

| `localStorage` key | Replaced by |
|---|---|
| `fesgholi:session`, `fesgholi:pending-phone` | HttpOnly session cookie, OTP challenge id |
| `fesgholi:profile`, `:addresses`, `:default-address`, `:orders` | Customer API |
| `fesgholi:cart`, `:promo`, `:checkout` | Cart and checkout API |
| `fesgholi:wishlist` | API when signed in; may stay local for guests |
| `theme` | Stays: a harmless preference |

Phase 6 deletes the retired keys on first load. Demo data is never imported.

## Reusable as is

- Page layouts, theme tokens and components.
- `lib/format.ts`, `lib/dates.ts`, `lib/numberWords.ts`: move to a shared package with tests.
- The context interfaces (`ShopState`, `AccountState`): pages already read everything through them, so they are the place to swap in the API.
- `e2e/`: the runner and selectors stay as the regression net.
