# Asset recovery report

## Images

The Stitch exports contain **no local image files**; every photograph is referenced from
`https://lh3.googleusercontent.com/aida-public/…`.

- **74 unique image URLs** were found across all exports (`<img src>`, `data-alt`, and one
  CSS `background-image` in `ui/_16`).
- **All 74 were downloaded successfully.** The default URL serves a 512 px preview, so
  each was fetched at original resolution (`=s0`, mostly 1408×768 JPEG).
- **67 are used** and live in `front/public/assets/images/` (`home/`, `categories/`,
  `products/`, `about/`, `account/`, `pages/`), renamed descriptively.
- **No image was replaced with stock, placeholder or generated imagery.**

### Recovered but intentionally not used (7)

They remain reachable through the original URLs in the exports; they were not copied
into the app:

| Origin | Content | Why unused |
|---|---|---|
| `ui/_6` ×4 | Alternative wishlist photos (romper, velvet dress, merino blanket, leather booties) | `_6` is the superseded wishlist version; `_1` photos are canonical. One of them embeds a pasted screenshot. |
| `ui/v3_2` ×1 | Terracotta ribbed romper shown for «سرهمی بافت نخی طرح خرس فندقی» | Conflicts with the photo used for the same product on wishlist, order details and invoice. |
| `ui/_12`/`_15` ×2 | Leather booties / an image that **contains UI screenshots** | Assigned to the wrong products in the exports (the same file stood for two different items). |

### Canonical photo per product

Where exports disagreed, the photo used by most screens was chosen so each product has
**one** photograph everywhere (shop, product, wishlist, cart, checkout, orders, order
details, invoice):

| Product | Canonical photo | Used by in exports |
|---|---|---|
| سرهمی بافت نخی طرح خرس فندقی | `products/hazelnut-bear-romper.jpg` | `_1`, `_2`, `_5` (v2/v3_2/_12/_15 used other photos) |
| پیراهن مجلسی دخترانه پاپیون‌دار مخمل‌پوش | `products/velvet-bow-party-dress.jpg` | `_1`, `_2`, `v2`, `v3_2` |
| پتوی بافت مرینوس ارگانیک شیری | `products/merino-milk-blanket.jpg` | `_1`, `_2`, `_5` |
| رامپر دکمه چوبی بافت وافل لطیف | `products/wooden-button-waffle-romper.jpg` | `_7`, `v3_2` (v2 showed the hazelnut romper) |
| پاپوش چرم لطیف بنددار نوزادی | `products/leather-lace-up-booties.jpg` | `_1`, `_5` |

The account overview's welcome banner keeps its own photo (`account/welcome-banner.jpg`),
which was not tied to a product.

## Fonts

- Vazirmatn (all weights 300–900) — self-hosted via `@fontsource/vazirmatn`. Same family
  the exports loaded from Google Fonts.

## Icons

- Material Symbols Outlined (web font) → inline SVG glyphs generated from
  `@material-symbols/svg-400` by `front/scripts/gen-icons.mjs`.
- 8 names used by the exports no longer exist in the npm package (`delete_outline`,
  `error_outline`, `expand_more`, `favorite_border`, `help_outline`, `local_offer`,
  `smartphone`, `temp_preferences_custom`); their outline + filled SVGs were downloaded
  from Google's Material Symbols endpoint into `front/scripts/icons-extra/`.
- **No icon is missing**; no raw ligature text (e.g. `shopping_bag`) is ever rendered.

## Not recoverable

| Item | Status |
|---|---|
| `index/screen.png`, `_17/screen.png`, `v2/screen.png`, `high_end_…/screen.png` | These "PNG" files are saved HTML error pages, not images. QA used Chrome renders of the corresponding `code.html` instead (no reference exists for `high_end_…`, which also has no HTML). |
| Brand logo artwork | No logo file exists in any export; all exports draw the logo as the Material Symbols `child_care` glyph in a terracotta circle, which is reproduced exactly. The favicon uses the same glyph. |
