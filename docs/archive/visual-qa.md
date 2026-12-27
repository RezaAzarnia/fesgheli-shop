# Visual QA

## Method

1. **Reference:** each original `ui/<dir>/code.html` was rendered in headless Chrome at the
   same viewport as the React route. The Stitch `screen.png` files were also inspected,
   but four of them are broken (HTML error pages), and a live render of the approved HTML
   is a more exact reference than a scaled screenshot.
2. **React:** the matching route on the Vite dev server, same viewport, full page.
3. Both images placed side by side and reviewed section by section: layout, grid,
   spacing, typography, colours, images, icons, borders/shadows, RTL alignment.
4. Differences were fixed and re-captured. Remaining differences are listed below; each
   is deliberate and has a reason.

Header/Footer always differ from the reference on pages other than `index`, because every
page now uses the `ui/index` Header and Footer, as required.

## Results — desktop (1440 px; auth pages 1024 px)

| Route | Reference | Result |
|---|---|---|
| `/` | `index` | Matches. Category counts come from the catalogue; `@fesgholi_kids` now reads left-to-right. |
| `/shop` | `_7` | Matches. Starts without the export's pre-selected demo filters (so the active-filter bar is hidden until a filter is chosen); first-card price is 340,000 (see data decisions). |
| `/product/mellow-bear-romper` | `v3_1` | Matches. |
| `/search?q=…` (no results) | `_8` | Matches; the breadcrumb previously hidden under the export's own header is now visible. |
| `/404` | `_11` | Matches. |
| `/wishlist` | `_1` | Matches; breadcrumb visible (was under the export's header). |
| `/about` | `_16` | Matches. |
| `/contact` | `_18` | Matches; breadcrumb row visible. |
| `/cart` | `v2` | Matches. |
| `/checkout/shipping` | `v3_2` | Matches; shipping shows «رایگان» (free-shipping rule) instead of 42,000; delivery dates are the next four days. |
| `/checkout/payment` | `svg` | Matches; recap boxes show the data entered on the shipping step. |
| `/payment/success`, `/payment/failed` | `_17`, `_3` | Match; values come from the order. |
| `/account` | `_12` | Matches; breadcrumb visible (overlapped by the export's header). |
| `/account/orders` | `_15` | Matches; every order item shows its canonical product photo. |
| `/account/orders/:id` | `_2` | Content matches; uses the shared account sidebar (narrower than `_2`'s own `w-96` sidebar). |
| `/account/addresses` | `_10` | Matches. |
| `/account/personal-info` (+ logout modal) | `_9`, `_4` | Match. |
| `/invoice/:id` | `_5` | Matches; table lists the order's items (see data decisions). |
| `/auth/login` | `_13` | Matches. |
| `/auth/otp` | `otp` | Matches, plus one added helper line (demo notice — no SMS is sent). |

## Results — phone (390 px)

Automated check on all 27 route variants (`npm run test:routes`): expected heading
visible, **no horizontal page overflow**, **no header element off-screen**, no console
errors — 56/56 pass. Spot screenshots reviewed: homepage, cart, mobile menu, shop
drawer.

Defects found at 390 px **that exist in the original exports too** and were fixed with
mobile-only constraints (no change at `sm` ≥ 640 px and up):

| Where | Original export | Fix |
|---|---|---|
| Header (all pages) | `index`: search box can't shrink, icons pushed off-screen | Below 640 px the search box moves into the menu overlay. |
| About hero | `_16`: decorative halo 8 px outside viewport | `overflow-x-clip` on the hero section. |
| Cart rows | `v2`: 21 px overflow | Row constrained to container width on mobile. |
| Order-detail items | `_2`: 48 px overflow | Same. |

A full pixel-by-pixel comparison of every page at phone width against the originals has
**not** been done; mobile verification is the automated checks plus the spot checks above.

## Functional bug found during QA

- **Logout modal hidden behind content** (personal-info and other account pages): the
  modal was declared inside the sticky sidebar, whose stacking context kept it under the
  page content. All modals now render through a portal into `<body>`, like the exports.
  Verified against `_4`'s screenshot.

## Deliberate data-driven differences

These come from making the same product/order show identical data on every screen; the
exports disagreed with each other.

| Item | Exports | React |
|---|---|---|
| Waffle romper price | `_7`: 384,000/480,000; `v2`, `v3_2`, `svg`: 340,000/425,000 | 340,000 / 425,000 everywhere |
| Order number | `FES-۱۴۰۲۹۸۲۴` (`_2`, `_12`, `_15`) vs `FES-۱۴۰۳۹۸۲۴` (`_3`, `_5`, `_17`) | `FES-14039824` |
| Order FES-14039824 items | romper + dress + blanket (`_2`, `_12`, `_15`); invoice `_5` lists romper + blanket + booties + gift box | romper + dress + blanket everywhere |
| Order total | 1,075,000 printed everywhere, but it does not equal the printed items + shipping | Computed: 1,165,000 items + 55,000 shipping = **1,220,000** on overview, orders, details and invoice |
| Shipping cost | `v3_2` 42,000; cart/payment «رایگان» for orders over 800,000 | Rule applied consistently: free ≥ 800,000, otherwise 42,000 |
| Recipient on payment recap | `svg`: «سارا محمدی», different address | Data entered on the shipping step |

## Other intentional deviations

- Every export's own header/footer, the account pages' «4-pillar» pre-footer strip and
  `v3_2`'s extra announcement bar are not rendered (global chrome comes from `index`).
- Content offset below the fixed header is normalised; several exports hid part of their
  first row under their own header.
- Mobile navigation drawer, shop list view, shop "no results for these filters" and the
  saved-address picker on the shipping step have no design source; they reuse existing
  approved styles (see `routes-map.md`).
- Demo honesty texts: OTP helper line, the contact/newsletter confirmation toasts and the
  payment button's processing label say the action is a demo.
