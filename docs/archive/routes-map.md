# Routes map

All storefront routes render inside `StoreLayout` (ui/index Header + Footer). Auth routes
render inside `AuthLayout` (no Header/Footer). Unknown paths render the 404 page.

| Route | Page component | Source export | Layout |
|---|---|---|---|
| `/` | `HomePage` | `index` | Store |
| `/shop` | `ShopPage` (scope: shop) | `_7` | Store |
| `/shop?sort=…&page=…&discount=1` | same | `_7` | Store |
| `/category/:slug` | `ShopPage` (scope: category) | `_7` | Store |
| `/product/:slug` | `ProductPage` | `v3_1` | Store |
| `/product/:slug?size-guide=1` | same, size-guide modal open | `v3_1` | Store |
| `/search?q=…` | `ShopPage` (scope: search) if matches, else no-results page | `_7` / `_8` | Store |
| `/wishlist` | `WishlistPage` (standalone, **not** an account page) | `_1` | Store |
| `/about` | `AboutPage` | `_16` | Store |
| `/contact` | `ContactPage` | `_18` | Store |
| `/cart` | `CartPage` | `v2` | Store |
| `/checkout/shipping` | `ShippingPage` | `v3_2` | Store |
| `/checkout/payment` | `PaymentPage` | `svg` | Store |
| `/payment/success?order=…` | `PaymentResultPage` (success) | `_17` | Store |
| `/payment/failed` | `PaymentResultPage` (failed) | `_3` | Store |
| `/account` | `AccountOverviewPage` | `_12` | Store → `AccountLayout` |
| `/account/orders` | `OrdersPage` | `_15` | Store → `AccountLayout` |
| `/account/orders/:orderId` | `OrderDetailsPage` | `_2` (content) | Store → `AccountLayout` |
| `/account/addresses` | `AddressesPage` | `_10` | Store → `AccountLayout` |
| `/account/personal-info` | `PersonalInfoPage` | `_9` (+ `_4` logout modal) | Store → `AccountLayout` |
| `/invoice/:orderId` | `InvoicePage` | `_5` | Store |
| `/auth` | redirect → `/auth/login` | — | Auth |
| `/auth/login?next=…` | `LoginPage` | `_13` | Auth |
| `/auth/otp?next=…` | `OtpPage` | `otp` | Auth |
| `/404`, `*` | `NotFoundPage` | `_11` | Store |

Category slugs: `rompers`, `girls`, `boys`, `hospital-set`, `bodysuits`, `knitwear`,
`pants`, `accessories`, `dresses`, `blankets`, `newborn`, `sleepwear`.
Demo order ids: `FES-14039824`, `FES-12994810`, `FES-12887122` (+ any order placed in
the demo checkout).

## Navigation relationships

```text
Header (every store page)
 ├─ logo ─────────────────────────────► /
 ├─ search (Enter) ───────────────────► /search?q=…  (empty query → /shop)
 ├─ account icon ─────────────────────► /account (signed in) | /auth/login
 ├─ heart (badge = wishlist size) ────► /wishlist
 ├─ bag (badge = cart pieces) ────────► /cart
 └─ nav: صفحه اصلی / · فروشگاه /shop · دسته‌بندی‌ها /#categories · کالکشن نوزادی /category/newborn
         · تخفیف‌های ویژه /shop?discount=1 · درباره ما /about · تماس با ما /contact

Home ─ category circle ─► /category/:slug     product card ─► /product/:slug
     ─ quick-buy / «خرید» ─► adds default variant to cart (toast)

Shop / category / search ─ card ─► /product/:slug
Product ─ «افزودن به سبد خرید» ─► cart (stays on page)   ─ related card ─► /product/:slug
Wishlist ─ «افزودن به سبد خرید» ─► cart   ─ remove ─► list updates (empty state when 0)

Cart ─► /checkout/shipping ─► /checkout/payment ─► /payment/success?order=ID
                                                        ├─ «پیگیری سفارش» ─► /account/orders/ID
                                                        └─ «مشاهده و چاپ فاکتور» ─► /invoice/ID
/payment/failed ─ «تلاش مجدد» / «تغییر روش پرداخت» ─► /checkout/payment ─ «بازگشت» ─► /cart
Guards: shipping/payment redirect to /cart when the cart is empty; payment redirects to
shipping when the shipping form is incomplete.

Account sidebar ─► /account · /account/orders · /wishlist · /account/addresses
                   · /account/personal-info · «خروج از حساب» → logout modal → /auth/login
/account/orders ─ «مشاهده جزئیات سفارش» ─► /account/orders/ID ─ «فاکتور» ─► /invoice/ID
Signed out + /account/** or /invoice/** ─► /auth/login?next=<path>

/auth/login ─ valid 09xxxxxxxxx ─► /auth/otp ─ 5 digits ─► next | /account
/auth/otp ─ back / «ویرایش شماره» ─► /auth/login (number kept)
```

## Links without an approved destination

The index footer and some pages link to FAQ, size-guide, shipping/returns policy, terms
and privacy pages. **No UI source exists for these pages**, so they route to `/contact`
rather than inventing new designs:

- Footer «پرسش‌های متداول», «راهنمای سایزبندی استاندارد», «رویه‌های ارسال و رهگیری»,
  «شرایط تعویض و مرجوعی», social icons → `/contact`
- Login «قوانین», «حریم خصوصی»; shipping «قوانین و ضمانت ۷ روزه فسقلی» → `/contact`
- Homepage «راهنمای سایزبندی» → `/product/mellow-bear-romper?size-guide=1` (the approved
  size-guide modal)
- Footer «راهنمای ست هدیه نوزاد» → `/category/hospital-set`

## Screens without UI source

| Needed by the brief | Status |
|---|---|
| Search **results** (non-empty) | No dedicated export; rendered with the approved shop layout (`_7`). |
| Category page | No dedicated export; rendered with the approved shop layout (`_7`), as the brief requires. |
| Mobile navigation drawer | `ui/index` has a menu button but no drawer design; the same nav pills are shown stacked under the header. |
| Shop "list view" | `_7` has the toggle but no list design; list view uses the same cards in two columns. |
| Shop "no results for these filters" | Not designed; a minimal message in the shop's card style with «پاک کردن همه». |
| FAQ / policies / terms / privacy / size-guide pages | Not designed; see above. |
