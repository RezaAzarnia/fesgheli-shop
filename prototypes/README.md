# Design prototypes

For review only. They are separate from the application and no production code uses them.
Open the files directly; no server is needed. Keep the folder inside the repository, because photos load from `front/public`.

| Prototype | Open | Shows |
|---|---|---|
| Admin | `admin-dashboard/index.html` | All 22 modules, 53 screens. Screens tagged ۱٫۱ or ۲ belong to later releases. Sign-in is at `#login` |
| Homepage | `storefront-home/index.html` | Three themes, age picker |
| Shopping path | `storefront-shop/index.html` | Shop, product, cart, checkout, account in three themes |

Nothing is saved, sent or paid. People, orders and figures are invented. Products and prices are the storefront's demo data, and claims such as "organic" still need evidence.

Checks (need `npm ci` in `front/` and Chrome); they also refresh `screenshots/`:

```
node prototypes/check-prototypes.cjs
node prototypes/check-admin.cjs
node prototypes/check-shop.cjs
```
