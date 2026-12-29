# Module sheet: the panel of the shop

Code: `apps/admin/` (React and Vite, a package of its own, [ADR 0007](../adr/0007-standalone-packages.md)). Look: design B, chosen by the owner on 2026-12-29 (D-12), with one change: the main menu is a sidebar on the right.
The approved design stays untouched in `prototypes/admin-v2/b-glass`; its style files were copied. What differs from it is in `src/styles/panel.css` only.

The panel decides nothing. It hides what a person may not do, and the server refuses it again.

## Life of a visit

| Question | Answer |
|---|---|
| First access | The owner is made by the server command `create-owner`, everybody else by an invitation. Both give a link `/setup#token` that works once. The token is taken out of the address before anything else happens |
| Sign-in | E-mail and password, then six digits of the authenticator app or a recovery code |
| Session | An HttpOnly cookie the program cannot read. The CSRF token is kept in memory only and asked for again with `GET /admin/me` when the page is loaded |
| Sensitive work | The server answers `REAUTH_REQUIRED`; the panel asks for a code and sends the same request once more |
| End | «خروج», «خروج از همه‌ی دستگاه‌ها», or any 401: back to sign-in, with the page kept that was open |
| Kept in the browser | Whether the menu is folded, and an unfinished stock count. No price, no customer, no token |

## Pages

| Section | State | Rights |
|---|---|---|
| Dashboard | real figures of goods and stock | `dashboard.read`; stock with `inventory.read` |
| Goods: list, form, categories, collections, brands, colours, sizes and guides, attributes | works | `catalog.*`, `prices.write`, `costs.*` |
| Store room: stock, movements, count, Excel | works | `inventory.*`, `catalog.import` |
| Orders, customers, discounts, money, reports | shown as «در دست توسعه», cannot be opened, no figure | - |
| Settings: texts of the shop, people and rights, audit trail, own account | works | `settings.write`, `staff.manage`, `roles.manage`, `audit.read` |

## Rules and trouble

| Case | Answer |
|---|---|
| A buying price is not in the answer | Its field is not shown. It is never shown as 0 |
| Price | Typed and shown in toman, sent in rials as text; Persian and Latin digits, with or without separators. A fraction is refused, not rounded |
| Somebody else saved meanwhile (409 `VERSION_CONFLICT`) | What was typed stays; the person chooses to load the new version |
| Making a product | First a draft with name and address. Each part of the form then saves itself, so a lost connection never leaves an unclear half |
| Stock, count | One `Idempotency-Key` per intention, kept when it is sent again |
| Publishing | Offered when the server says nothing is missing (`missing`); the list on the side is that of the server |
| Picture | Made smaller in the browser, sent, then asked for until it is ready. A failed one says why |
| No connection, slow server | A sentence and «دوباره»; what was typed stays |
| An unknown error | Its request id is shown, to find it in the log |
| Leaving a form with unsaved text | The browser and the menu ask first |

## Accepted when

| # | Case | Proof |
|---|---|---|
| 1 | From the link of the first owner to a product with picture, price and stock that a customer sees in the shop; taken back, it is gone | `apps/admin/e2e/flow.cjs` |
| 2 | Somebody without `costs.read` sees no buying price and no page they may not open | same |
| 3 | A sensitive change asks for the code and is then done; a conflict loses nothing | same |
| 4 | Every page at 1440, 1366, 1280, 1000 and 390 pixels: nothing wider than the screen, no error in the console, no invented figure | `apps/admin/e2e/pages.cjs` |
| 5 | Folded menu, submenus, keyboard and drawer on a phone | same |
| 6 | Money, digits, dates | `apps/admin/test/*.test.ts` |
