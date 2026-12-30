# Fesgholi — frontend

React 19 + TypeScript + Vite 8 implementation of the approved Google Stitch designs in
`../../` (the `ui/` folder). Persian, RTL, Vazirmatn.

## Commands

```bash
npm install
npm run dev          # http://localhost:5173  (add --host 127.0.0.1 if localhost resolves to ::1 only)
                     # address search needs NESHAN_SERVICE_API_KEY; D:\fesgheli-dev\scripts\start.cmd sets it from config\map.env
npm run build        # type-check + production build into dist/
npm run preview      # serve dist/
npm run lint         # oxlint
npm run icons        # regenerate src/components/common/iconPaths.ts (also runs before dev/build)

# QA — needs the dev server running and Google Chrome installed
npm run test:smoke   # 2 steps, hard limit 45 s
npm run test:browser # all three below against the real API and an empty test database (FESGHELI_TEST_ENV)
npm run test:routes  # every route at 1440 px and 390 px: heading, overflow, console errors
npm run test:e2e     # interaction flows (cart, checkout, account, auth, …), hard limit 180 s
```

Test options: `BASE=http://127.0.0.1:5173` (default) and `CHROME_PATH=…` (default:
`C:/Program Files/Google/Chrome/Application/chrome.exe`). Failure screenshots go to
`e2e/artifacts/` (git-ignored). Every step has its own timeout, the whole run has a hard
wall-clock limit, the browser is always closed and the process always exits.

## How the designs are reproduced

- **Tailwind CSS 3** — the same engine as the Stitch CDN, so the exported class names are
  used unchanged. `tailwind.config.cjs` holds the exported tokens.
- **Colours** are CSS variables (`src/styles/theme.css`): `:root` = `ui/index` palette
  (Header, Footer, global theme); `.theme-shop`, `.theme-account`, … re-declare the few
  tokens whose values differ in a page family's export.
- **`@tailwindcss/forms`** is scoped to `.tw-forms` — only pages whose export used it.
- **Icons** are inline SVGs of the Material Symbols glyphs (`<Icon name="…" />`).
- **Header/Footer** come only from `ui/index` (`src/components/layout/`).

## Structure

```text
src/
  components/
    layout/    Header, Footer, StoreLayout (fixed header + spacer), AuthLayout
    account/   AccountLayout, AccountSidebar (+ logout modal)
    products/  Home cards, ShopProductCard, RelatedProductCard
    common/    Icon (+ generated iconPaths), Modal (portal)
  pages/       one component per route; account/ and auth/ sub-folders
  routes/      AppRoutes (lazy-loaded pages)
  context/     ShopProvider (cart, wishlist), AccountProvider (session,
               profile, addresses, orders), ToastProvider
  data/        categories, product copy, and the sample goods for the import and the tests
  lib/         formatting (Persian digits/prices), catalogue filters, dates, orders
  styles/      index.css, theme.css, color-keys.json
e2e/           hang-proof Playwright runner + smoke / routes / flows suites
scripts/       gen-icons.mjs, icons-extra/ (vendored glyphs)
public/assets/images/   recovered Stitch photographs
```

## What the browser keeps

Goods, cart, account, addresses and orders are on the server (`../docs/modules/storefront-connection.md`, `../docs/modules/orders.md`).

- `localStorage`: the wishlist and the theme.
- `sessionStorage`, until the tab closes: the number a code was sent to, the ids of the chosen address and way of sending, and the key of an order that got no answer yet.
- Session and cart are cookies that no script can read.

Payment goes to the test gateway while the API runs with `PAYMENT_PROVIDER=sandbox`; no money moves. There is no newsletter and no contact form until one is really connected.

See `../docs/archive/` for the UI inventory, routes map, asset report and visual QA notes.
