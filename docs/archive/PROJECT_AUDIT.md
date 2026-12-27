# Project audit

Audited 2026-12-26 at commit `bab41c1` (tag `baseline/pre-phase-0`, branch `phase-0/audit-and-architecture`).
Every finding was either read in the code or reproduced on localhost; the "Evidence" column says which.
Paths are relative to the repository root. No application code was changed in Phase 0.

## 1. Inventory

| Area | What is there |
|---|---|
| `front/` | React 19, TypeScript 6, Vite 8, Tailwind 3.4, React Router 7 SPA. 21 page components, 3 themes, RTL, self-hosted Vazirmatn |
| `back/server.mjs` | 207 lines of plain Node HTTP: a proxy to Neshan reverse geocoding and search, plus `/health`. No database, users, products or orders |
| `docs/` | 5 documents about the UI port and visual QA |
| Data | 35 products, 12 categories, 1 demo customer, 2 addresses, 3 orders, all in TypeScript modules under `front/src/data/` |
| Tests | 3 Playwright-core scripts (smoke, routes, flows). No unit, API, database, security or CI tests |
| Deployment | Nothing: no Docker, Nginx, CI or hosting configuration |

## 2. Baseline check results (run 2026-12-26)

| Check | Result |
|---|---|
| `npm ci`, `npm run lint`, `npm run build` | Pass. Lint reported no output. Build warns about one 1,270 kB chunk (the map) |
| `npm run test:smoke` | 3 passed |
| `npm run test:routes` | 58 passed |
| `npm run test:e2e` | **43 passed, 1 failed** (see F-01). `docs/responsive-qa.md` claims 44 of 44 |
| `npm audit` | **4 vulnerable packages: 2 critical, 1 high, 1 moderate** (see S-09) |
| `e2e/capture-themes.cjs` | Not run. Its default output folder is another tool's private folder on one PC (line 9) |
| Docker, PostgreSQL client | Not installed on this PC. Needed before Phase 1 |

## 3. Security findings

Severity assumes the current code were put online as a real shop.

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| S-01 | Critical | **No real login.** Any 5-digit code is accepted and no SMS is sent | `front/src/pages/auth/OtpPage.tsx:97-111`; `00000` accepted in a live probe |
| S-02 | Critical | **Every new visitor is already signed in** as demo customer «سارا احمدی». The session is a boolean in `localStorage`, default `true` | `front/src/context/AccountProvider.tsx:8`; reproduced: a fresh browser opens `/account` with that name |
| S-03 | Critical | **No payment.** The pay button waits 1.2 s and creates an order in the browser | `front/src/pages/PaymentPage.tsx:103-114` |
| S-04 | Critical | **The success page confirms orders that do not exist.** An unknown id falls back to the first stored order | `front/src/pages/PaymentResultPage.tsx:34`; reproduced with `?order=FAKE-1` |
| S-05 | Critical | **Prices, discounts, shipping and totals are computed in the browser** and quantities read from storage are not validated | `front/src/context/ShopProvider.tsx:59-68`; a stored quantity of −5 gave a total of −1,488,000 toman |
| S-06 | High | **One request crashes the map backend.** `GET //` throws an uncaught `Invalid URL` and the process exits | `back/server.mjs:70`; reproduced |
| S-07 | High | Coupon codes and their values ship in the JavaScript bundle, with no usage limits | `front/src/context/shop.ts:7` |
| S-08 | Medium | Map proxy allows any origin (`*`), so any site can spend the Neshan quota. Its rate limit is per process, keyed on socket address (all users share one behind Nginx), and never evicts old entries. Coordinates are not validated and upstream errors are returned to callers | `back/server.mjs:32-49,53,85,135,139` |
| S-09 | Medium | Vulnerable dependencies, all fixable. `maplibre-gl` (critical, XSS sanitizer bypass) is the one that reaches customers. `vite` (critical, RCE) needs a network-exposed dev server; ours binds to 127.0.0.1. The `react-router` advisories concern server rendering, which this SPA does not use. `postcss-selector-parser` is build-time only | `npm audit` |
| S-10 | Medium | Personal data (name, phone, address, orders) stays in `localStorage` after sign-out, and signing in with another number still shows the previous person's data | `AccountProvider.tsx:16-20` |
| S-11 | Low | `next` after login is not validated. The router blocks external addresses, so this is not an open redirect, but login then hangs with an uncaught error | `OtpPage.tsx:110`; reproduced with three payloads |
| S-12 | Low | No security headers are defined anywhere | No server configuration exists |

No API keys were found by a pattern search of the full Git history. No `.env` files other than examples were ever committed.

## 4. Functional findings

| ID | Severity | Finding | Evidence |
|---|---|---|---|
| F-01 | Low | **Mobile menu closes itself** if opened just after a search or link, before the next page renders. This is the failing E2E test, 3 of 3 runs in isolation; a trace shows the drawer opening and the route commit closing it | `front/src/components/layout/Header.tsx:80-87` |
| F-02 | High | **Map search and address lookup have no production route.** They work only through a Vite dev plugin that duplicates `back/server.mjs`. On the production build `/api/neshan/...` returns the HTML page | `front/vite.config.ts:25-165`; reproduced on `vite preview` |
| F-03 | High | **No variants.** Colour and size are two free-text lists; stock is one boolean per product and is `true` for all 35. The cart does not check stock | `front/src/types/index.ts:41-73` |
| F-04 | Medium | Order number is the last 8 digits of the clock: it repeats about every 27.8 hours, and an order with a repeated number replaces the old one | `front/src/lib/orders.ts:23`; `AccountProvider.tsx` `addOrder` |
| F-05 | Medium | Coupon split loses money to rounding: 50,000 over three 340,000 items gives lines totalling 969,999, not 970,000 | `front/src/lib/orders.ts:24,36` |
| F-06 | Medium | Corrupt stored data blanks the whole site: there is no error boundary | Reproduced with `fesgholi:orders = {}` |
| F-07 | Medium | Only 5 of 31 provinces, and the checkout list (has مازندران) differs from the account list (has البرز) | `ShippingPage.tsx:11`, `AddressesPage.tsx:8` |
| F-08 | Medium | Delivery day is stored as an index ("day 0"), so its meaning shifts every day. There is no capacity or holiday logic | `ShopProvider.tsx` `INITIAL_CHECKOUT`, `lib/dates.ts` |
| F-09 | Medium | Quick-add buttons add the first size without asking. For baby clothing this invites wrong-size orders | `components/products/HomeCards.tsx`, `data/products.ts` `defaultVariant` |
| F-10 | Low | New visitors get 3 cart items and 4 favourites they did not choose | `ShopProvider.tsx:18-23` |
| F-11 | Low | Contact form and newsletter discard input (they do say so) | `ContactPage.tsx:17-28`, `Footer.tsx` |
| F-12 | Low | Two booties show 10% off, but the prices give 9% and 11% | `mellow-lace-up-booties`, `leather-lace-up-booties` in `data/products.ts` |
| F-13 | Low | Unused Parsimap code: 3 files, 968 lines, imported by nothing else | `components/map/Parsimap*`, `lib/parsimap.ts` |

## 5. Content findings that block launch

**15 of the 67 photos have interface screenshots baked into them** (menus, fake prices, buttons), and some show another
brand, «قندلی». Customers see these today on the home, categories, about, cart, order and invoice pages.

- `home/`: `banner-gift-sets`, `community-2`, `community-3`, `community-5`
- `categories/`: `bodysuits`, `boys`, `knitwear`
- `about/`: `collection-display`
- `pages/`: `search-cat-bodysuits`, `search-cat-girls`, `search-cat-newborn`
- `products/`: `cable-knit-swaddle-blanket`, `mellow-bear-romper-buttons`, `merino-milk-blanket`, `velvet-bow-party-dress`

`products/sleeveless-sleeping-bag` also has a grey frame around the photo, and a small tag in `about/gift-flatlay` reads «درباره ما».

The whole set came from a design tool's export and looks generated, not photographed from stock. At least two photos
contradict the product name: "leather" booties are knitted, and the "long-sleeve" bodysuit has short sleeves. **Real product photography is needed.**

Other content that cannot go live unverified:

- Reviews, ratings, review counts and sales counts are invented (`data/productContent.ts`, `data/products.ts`).
- Phone, address and guild number («شناسه صنفی») on the invoice are placeholders unless the owner confirms them (`InvoicePage.tsx:91,134-136`). The invoice also calls itself official («فاکتور رسمی»).
- "100% organic", "anti-allergy certificate" and similar claims need evidence.
- Seasonal text is out of date: "spring and summer 1404", "© 1403", while today is 5 Dey 1405.
- The brand is spelled Fesgheli (brief, folder) and Fesgholi (code, e-mail, Instagram).

## 6. Quality observations

- Strengths: consistent RTL and Persian digits, three working themes, lazy routes, no horizontal overflow at 390 px, all visible controls on six checked pages have names, honest demo labels.
- All pages share one title and there is no per-page metadata or server rendering, so product pages will be weak in search and link previews.
- The homepage loads about 3.5 MB of images. Of 35 `<img>` tags, 7 load lazily; there are no responsive sizes or WebP/AVIF photos.
- On a 390 px phone the first product with a price starts about 2,000 px down a 7,800 px page.
- Text at 11 px is common (43 elements under 12 px on the homepage).
- `/checkout/shipping` has no `<h1>`.
- `docs/` and `back/README.md` are partly stale: the README says the backend has not started, and `missing-assets.md` says no photo problems remain.

## 7. Evidence and limits

- Screenshots of all 25 page states at 1440 and 390 px: `docs/evidence/storefront-before/`. Re-run with `docs/evidence/capture-storefront.cjs`.
- Only the white theme was captured. Cream and dark were not re-reviewed page by page.
- Neshan was not tested against the live service: no key is configured here.
- Accessibility was sampled, not audited; no screen reader was used.
