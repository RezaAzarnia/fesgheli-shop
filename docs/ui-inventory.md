# UI inventory — Stitch exports → React

Source folder: `ui/` (sibling of `fesgholi-project/`). Every export was read in full
(`code.html`) and its `screen.png` inspected; pages were identified from their visible
content, not from folder names. The original exports were **not modified**.

Paths below are relative to `ui/`.

## Screens

| Source dir | HTML | Screenshot | Identified page | React route | Status / selection |
|---|---|---|---|---|---|
| `index` | `index/code.html` | `index/screen.png` — **not an image** (saved HTML error page) | Homepage | `/` | Approved. **Sole source for the global Header, Footer, background and theme.** QA compared against a Chrome render of `code.html`. |
| `_7` | `_7/code.html` | `_7/screen.png` (1024×2251) | Shop / filters | `/shop`, `/category/:slug`, `/search?q=` (with results) | Approved. Category and search views reuse this layout. |
| `v3_1` | `v3_1/code.html` | `v3_1/screen.png` | Product detail (سرهمی بافت ملو) | `/product/:slug` | Approved. Layout used for every product; only this product has full editorial copy. |
| `_8` | `_8/code.html` | `_8/screen.png` | Search — no results | `/search?q=` (no matches) | Approved. |
| `_1` | `_1/code.html` | `_1/screen.png` | Wishlist (filters, sort, add to cart, recommendations, empty state, toast) | `/wishlist` | **Selected** wishlist version (see ambiguities). |
| `_6` | `_6/code.html` | `_6/screen.png` (1440×1600) | Wishlist (simpler variant, "مشاهده جزئیات" cards) | — | Not used — superseded by `_1`. |
| `_16` | `_16/code.html` | `_16/screen.png` | About us | `/about` | Approved. |
| `_18` | `_18/code.html` | `_18/screen.png` | Contact us (form + channels) | `/contact` | Approved. |
| `v2` | `v2/code.html` | `v2/screen.png` — **not an image** | Shopping cart | `/cart` | Approved. QA against a Chrome render of `code.html`. |
| `02_cart_reference.png` | — | `02_cart_reference.png/screen.png` | Screenshot of an **earlier localhost build** of the cart (browser chrome visible) | — | Reference only. Contains elements (Shaparak badge, guarantee/support boxes) that `v2` explicitly removes, so `v2` was treated as the newer approved cart. |
| `v3_2` | `v3_2/code.html` | `v3_2/screen.png` | Checkout step 2 — shipping info, map, delivery day/slot | `/checkout/shipping` | Approved. |
| `svg` | `svg/code.html` | `svg/screen.png` | Checkout step 3 — final payment | `/checkout/payment` | Approved (folder name is misleading). |
| `_17` | `_17/code.html` | `_17/screen.png` — **not an image** | Payment success / order confirmation | `/payment/success` | Approved. QA against a Chrome render. |
| `_3` | `_3/code.html` | `_3/screen.png` | Payment failed | `/payment/failed` | Approved. Shares its template with `_17`. |
| `_12` | `_12/code.html` | `_12/screen.png` | Account overview | `/account` | Approved. Defines the shared account sidebar. |
| `_15` | `_15/code.html` | `_15/screen.png` | My orders | `/account/orders` | Approved. (`<title>` wrongly says "نمای کلی حساب".) |
| `_2` | `_2/code.html` | `_2/screen.png` | Order details | `/account/orders/:orderId` | Content approved; its own sidebar variant replaced by the shared sidebar. |
| `_10` | `_10/code.html` | `_10/screen.png` | My addresses (+ add/edit modal, delete confirmation, empty state) | `/account/addresses` | Approved. |
| `_9` | `_9/code.html` | `_9/screen.png` | Personal information (view + edit form) | `/account/personal-info` | Approved. |
| `_4` | `_4/code.html` | `_4/screen.png` | Personal information with **logout confirmation modal** open | (modal on every account page) | Approved modal design. |
| `_5` | `_5/code.html` | `_5/screen.png` | Invoice (with product photos, print CSS) | `/invoice/:orderId` | **Selected** invoice version. |
| `pdf` | `pdf/code.html` | `pdf/screen.png` | Invoice (icon rows, tax line, signature stamp) | — | Not used — alternative of `_5` without product photographs. |
| `_13` | `_13/code.html` | `_13/screen.png` | Login / register (mobile number) | `/auth/login` | Approved. No storefront header/footer. |
| `otp` | `otp/code.html` | `otp/screen.png` | OTP verification | `/auth/otp` | Approved. No storefront header/footer. |
| `_11` | `_11/code.html` | `_11/screen.png` | 404 | `/404`, `*` | Approved. |
| `warm_artisanal_boutique` | `DESIGN.md` | — | Design-system notes (tokens, typography, component rules) | — | Used as reference for token meaning only; values were taken from the HTML configs. |
| `high_end_luxury_editorial_…` | — | `screen.png` — **not an image** | Nothing recoverable | — | Ignored (no HTML, broken screenshot). |

## Ambiguous selections

- **Wishlist `_1` vs `_6`** — both are wishlist pages. `_1` is the more complete design
  (filter pills, sort, add-to-cart, recommendations, empty state, toast) and its product
  photos are the ones reused by order details and invoice; `_6`'s fourth card even
  contains a pasted screenshot. `_1` was selected.
- **Invoice `_5` vs `pdf`** — `_5` shows product photographs (required for consistent
  product imagery across the site) and carries the print stylesheet; `pdf` uses generic
  icons. `_5` was selected.
- **Cart `v2` vs `02_cart_reference.png`** — see table; `v2` is the export, the PNG is a
  photo of an earlier implementation.
- **Order details sidebar** — `_2` ships a different sidebar from the five other account
  pages; the shared sidebar is used everywhere as required.

## Global chrome found in other exports (intentionally dropped)

Every export except `_13`/`otp` contains its own header and footer; only `ui/index`'s
were implemented. Also dropped as footer-area chrome:

- the "4-pillar trust strip" placed between `<main>` and `<footer>` on `_12`, `_15`,
  `_10`, `_9`, `_4` (the index footer has its own service strip);
- the separate announcement bar above `v3_2`'s header.

## Styles, fonts, icons, dependencies per export

- All exports use the **Tailwind CSS CDN (v3)** with an inline `tailwind.config`.
  Spacing, radius and typography tokens are identical everywhere; **colour tokens drift**
  between page families (e.g. `accent-terracotta-deep` is `#8E4C37` on index but
  `#8F3E29` on account pages). Families and their exact values are in
  `front/src/styles/theme.css`.
- `@tailwindcss/forms` was enabled on `_1`, `_4`, `_5`, `_8`, `_9`, `_10`, `_12`, `_15`,
  `v3_2` only → scoped with the `.tw-forms` class.
- Font: **Vazirmatn** (Google Fonts) everywhere → self-hosted via `@fontsource/vazirmatn`.
- Icons: **Material Symbols Outlined** web font (ligatures) → replaced by inline SVGs of
  the same glyphs (`@material-symbols/svg-400`, plus 8 renamed glyphs vendored from
  Google's Material Symbols endpoint in `front/scripts/icons-extra/`). Several exports
  also inline Heroicons/Lucide-style SVGs; those were kept verbatim.
- Per-page CSS carried over: `price-num` (`v2`, `v3_1`), `map-pattern` (`v3_2`),
  print rules and the Vazirmatn override (`_5`), `main>:first-child` margin trim
  (index family).
- Images: 74 unique remote images on `lh3.googleusercontent.com/aida-public/…` (no
  local image files exist in the exports). See `missing-assets.md`.
