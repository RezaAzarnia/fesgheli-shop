# API contract plan

REST, JSON, `/api/v1`. Built so far: sign-in, sessions, staff, roles, audit; the exact form is `apps/api/openapi.json`. The rest is a plan. The OpenAPI file is generated from the code; CI fails if the committed client is out of date or a change breaks the contract.
Swagger UI is off in production.

## 1. Conventions

| Topic | Rule |
|---|---|
| Names | camelCase JSON, plural nouns |
| Money | Fields end in `Irr`, such as `"priceIrr": "3400000"`: a string, always rials. Frontends format tomans |
| Time | ISO 8601 UTC |
| Unknown fields | Rejected with `422` |
| Lists | Public: `?page=&pageSize=` (max 48), because goods are also sorted by price and relevance and the shop shows page numbers. Admin: `?page=&pageSize=&sort=` with allow-listed sort fields (max 100) |
| Conflicts | `version` in the body; stale gives `409 VERSION_CONFLICT` |
| Duplicate safety | `Idempotency-Key` (UUID) required on checkout, payment, refund, return creation and stock corrections |
| Not yours | `404`, not `403`, for another customer's resource |
| Caching | Public catalogue: ETag and 60 seconds. Anything personal: `no-store` |

Error shape (RFC 9457 `application/problem+json`):

```json
{ "type": "about:blank", "status": 409, "code": "OUT_OF_STOCK",
  "title": "موجودی کافی نیست", "requestId": "req_7F2A91",
  "errors": [{ "field": "items[0]", "code": "ONLY_LEFT", "meta": { "available": 2 } }] }
```

`code` is stable and the frontend maps it to Persian text. No stack trace, SQL or upstream body is ever returned.

## 2. Public and customer endpoints

| Method and path | Purpose | Auth |
|---|---|---|
| `GET /home` | Published homepage sections with products | none |
| `GET /products` | **Built.** Filters: `q`, `category`, `collection`, `brand`, `gender`, `age`, `size`, `color`, `attribute`, `minPriceIrr`, `maxPriceIrr`, `inStock`, `discount`; `sort`; `facets=true` for the counts. Rules: [sheet](modules/shop-catalogue.md) | none |
| `GET /products/{slug}`, `/products/{slug}/related` | **Built.** Product, variants, pictures, size guide; related goods | none |
| `GET /categories`, `/collections`, `/collections/{slug}`, `/redirects?path=` | **Built** | none |
| `GET /products/{slug}/reviews` | | none |
| `GET /content/pages/{slug}`, `/content/faq`, `/content/menus` | | none |
| `GET /geo/provinces`, `/geo/provinces/{id}/cities` | | none |
| `GET /geo/reverse`, `/geo/search` | Neshan, with validated coordinates, cache and quota | session or guest cart |
| `POST /auth/otp/request` | Always the same answer, whether or not the number exists | none |
| `POST /auth/otp/verify` | Sets the session cookie, merges the guest cart | none |
| `GET /auth/session` | Who is signed in, CSRF token | anyone |
| `POST /auth/logout`, `/auth/logout-all`; `GET /me/sessions`, `DELETE /me/sessions/{id}` | Sign out, devices | customer |
| `GET`, `PUT /me` | **Built.** Names. Changing the phone needs a new OTP | customer |
| `GET`, `POST /me/addresses`; `PUT`, `DELETE /me/addresses/{id}` | **Built** | customer |
| `GET /me/wishlist`; `PUT`, `DELETE /me/wishlist/{productId}` | | customer |
| `GET /cart`; `PUT`, `DELETE /cart/items/{variantId}` | **Built.** Client sends variant and quantity only | guest or customer |
| `PUT`, `DELETE /cart/coupon` | | guest or customer |
| `GET /checkout?addressId&methodId` | **Built.** Prices, ways of sending and the total | customer |
| `POST /checkout/orders` | **Built.** Creates the order (`Idempotency-Key`), returns where to pay | customer |
| `POST /me/orders/{number}/payment`, `…/payment/check` | **Built.** Where to pay an unpaid order; ask the gateway | customer |
| `GET /me/orders`, `/me/orders/{number}` | **Built.** The invoice is made from the order | customer |
| `POST /me/orders/{number}/cancel` | **Built.** Only while unpaid | customer |
| `GET`, `POST /me/returns`; `POST /me/reviews` | | customer |
| `POST /contact`, `/newsletter` | Rate limited | none |
| `GET`, `POST /payments/test-gateway/{token}` | **Built.** The page of the test gateway; does not exist without `PAYMENT_PROVIDER=sandbox` | whoever has the token |
| `GET`, `POST /payments/callback/{provider}` | With the real gateway only: its browser return. It proves nothing; the result page asks | none, untrusted |

Checkout request. No price, discount, status or customer id is accepted:

```json
{ "addressId": "uuid", "methodId": "uuid", "expectedTotalIrr": "10620000", "termsAccepted": true }
```

`expectedTotalIrr` is only compared: if the server's total differs, the answer is `409 PRICE_CHANGED`.

The result page calls `GET /me/orders/{number}` and shows that status. The URL alone proves nothing.

## 3. Admin endpoints

All under `/api/v1/admin`, admin cookie, staff session, one permission per route. A startup test fails if any admin route has none.

| Area | Endpoints | Permission |
|---|---|---|
| Auth | `/auth/login`, `/auth/mfa`, `/auth/setup/info`, `/auth/setup/finish` | none, rate limited |
| Own account | `/me`, `/me/sessions`, `/auth/reauth`, `/auth/password`, `/auth/recovery-codes`, `/auth/logout`, `/auth/logout-all` | any staff |
| Dashboard | `/dashboard/summary`, `/sales`, `/queues`, `/alerts` | `dashboard.read` |
| Products (**built**, [sheet](modules/products.md)): `/products`, `/products/{id}`, `/products/{id}/variants`, `/variants/{id}` | `GET` (`page`, `pageSize`, `sort`, filters), `POST`, `PUT` with `version`; no `DELETE` | `catalog.read`, `catalog.write` |
| `/products/{id}/size-system` (**built**) | `PUT` with the new system and every size as `{ from, to }`; only before the first publication | `catalog.write` |
| `/products/{id}/status`, `/collections/{id}/status` (**built**) | `PUT`; a product must be complete ([sheet](modules/media.md)) | `catalog.publish` |
| Pictures (**built**, [sheet](modules/media.md)): `POST /media` with the file as body, `GET /media/{id}`, `PUT /products/{id}/media` | One upload per request; the list of a product is sent whole | `catalog.read`, `catalog.write` |
| Prices of up to 500 variants, all or nothing (**built**) | `PUT /variants/prices`, `PUT /variants/costs`, `GET /variants/{id}/price-history` | `prices.write`, `costs.write`, `catalog.read` (buying prices only with `costs.read`) |
| Excel out and in, counting | `/admin/excel/products`, `/admin/inventory/counts` | Done: [sheet](modules/excel-and-count.md) |
| Base lists (**built**, [sheet](modules/catalog-basics.md)): `/brands`, `/colors`, `/size-guides`, `/size-systems`, `/size-systems/{id}/sizes`, `/sizes/{id}`, `/attributes`, `/categories` | `GET`, `POST`, `PUT /{id}` with `version`, `PUT …/order`; no `DELETE` | `catalog.read`, `catalog.write` |
| Stock (**built**, [sheet](modules/inventory.md)): `GET /inventory` with `state`, `productId`, `categoryId`, `code`; `GET /inventory/movements` | Low and out of stock are the filter `state`, not routes of their own | `inventory.read` |
| `POST /inventory/adjustments` (**built**) | Differences with a reason, all lines or none; `Idempotency-Key` required | `inventory.adjust` |
| `PUT /inventory/thresholds` (**built**) | From which number goods count as low | `inventory.adjust` |
| Collections (**built**) | `GET`, `POST`, `PUT /{id}`, `POST /preview` of rules, `GET` and `PUT /{id}/products` | `catalog.read`, `catalog.write` |
| Media | `POST /media`, `GET`, `PATCH`; unused files are removed by a job | `catalog.write` |
| Inventory | levels, movements, `/adjustments`, `/receipts` | `inventory.read`, `.adjust` |
| Purchasing, expenses | `/suppliers`, `/purchases`, `/purchases/{id}/receipts`, `/expenses`, `/expenses/{id}/void` | `purchases.manage`, `expenses.manage` |
| Import, export | `/data-jobs`, `/data-jobs/exports` | `catalog.import`, plus `prices.write` or `inventory.adjust` by column |
| Orders (**built**, [sheet](modules/orders.md)) | `GET /orders`, `/orders/{id}`; `POST …/steps`, `…/cancel`, `…/accept`, `…/payment/check` | `orders.read`, `.fulfil`, `.cancel`, `payments.read` |
| Ways of sending (**built**) | `GET`, `POST /shipping-methods`, `PUT /shipping-methods/{id}` | `orders.read`, `settings.write` |
| Customers | list, detail, `/block`, `/sessions:revoke`, `/reveal-contact` | `customers.read`, `.manage`, `.pii` |
| Refunds | create, `/approve`, `/reject`, `/complete` | `refunds.request`, `.approve` |
| Coupons, returns, reviews | CRUD plus transitions | `coupons.*`, `returns.*`, `reviews.moderate` |
| Content | entries, versions, `/preview`, `/publish`, `/schedule`, `/archive` | `content.write`, `.publish` |
| Notifications | templates, log, campaigns | `notifications.*` |
| Reports | `/reports/{name}`, CSV as a background job | `reports.read`, `.export` |
| Staff | list, invite, `/{id}/role`, `/{id}/suspend`, `/{id}/reset-access` | `staff.manage` |
| Roles | list, `/{code}/permissions` | `roles.manage` |
| Audit, security events | read only | `audit.read` |
| Settings | grouped keys, versioned | `settings.write` |

Status changes go through `POST /orders/{id}/transitions { "to": "PACKED", "version": 4 }`, never by editing a status field.

## 4. Replacing today's code

| Today | Becomes |
|---|---|
| `data/products.ts`, `lib/catalog.ts` filters | `GET /products` |
| `ShopProvider` cart, totals, coupon | `/cart` |
| `lib/orders.ts` `buildOrder` | `POST /checkout/orders` |
| `AccountProvider` | `/auth`, `/me` |
| `/api/neshan/geocode/*` | `/geo/*`; old paths stay until the storefront switches |
| `curatedTabs`, banners, `SIZE_GUIDE`, footer links | `/home`, `/content` |
