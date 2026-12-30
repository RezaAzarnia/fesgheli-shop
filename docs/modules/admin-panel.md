# Module sheet: the panel of the shop

Code: `apps/admin/` (React and Vite, a package of its own, [ADR 0007](../adr/0007-standalone-packages.md)). Look: design B, chosen by the owner on 2026-12-29 (D-12), with one change: the main menu is a sidebar on the right.
The approved design stays untouched in `prototypes/admin-v2/b-glass`; its style files were copied. What differs from it is in `src/styles/panel.css` only.

The panel decides nothing. It hides what a person may not do, and the server refuses it again.

## Life of a visit

| Question | Answer |
|---|---|
| First access | The owner is made by the server command `create-owner`, everybody else by an invitation. Both give a link `/setup#token` that works once. The token is taken out of the address before anything else happens |
| Sign-in | E-mail and password. Whoever has turned the second factor on in «حساب من» also writes six digits of the authenticator app or a recovery code |
| Session | An HttpOnly cookie the program cannot read. The CSRF token is kept in memory only and asked for again with `GET /admin/me` when the page is loaded, and when another window has given the session a new one (403 `CSRF_REFUSED`); the request is then sent again, once |
| Sensitive work | The server answers `REAUTH_REQUIRED`; the panel asks for the password, or for a code where the second factor is on, and sends the same request once more. A wrong answer is said in the same window and ends nothing |
| The session ends under an open page (401 `UNAUTHENTICATED`) | The sign-in covers the page, nobody else can read it. The same person signs in again: the page goes on and its request is sent. Another person, here or in another window of the same browser: the program starts anew, and a bulk change or a waiting save of the one before does not go on in their name |
| End | «خروج», «خروج از همه‌ی دستگاه‌ها»: asks about unsaved text first; without an answer of the server it says that the person is still signed in |
| Kept in the browser | Whether the menu is folded, and an unfinished stock count. No price, no customer, no token |

## Pages

| Section | State | Rights |
|---|---|---|
| Dashboard | real figures of goods and stock | `dashboard.read`; stock with `inventory.read` |
| Goods: list, form, categories, collections, brands, colours, sizes and guides, attributes | works | `catalog.*`, `prices.write`, `costs.*` |
| Store room: stock, movements, count, Excel | works; applying a file asks for the code again after ten minutes (D-40) | `inventory.*`, `catalog.import` |
| Orders: list by stage, one order with its goods, address, payments and history, the next step, cancelling, a payment in review, the printed invoice | works | `orders.read`; steps `orders.fulfil`; cancelling and accepting `orders.cancel`; payments and asking the gateway `payments.read`; phone, address and the invoice `customers.pii` |
| Ways of sending | works; without one the checkout of the shop is closed, and the page says so | `settings.write` |
| Customers, discounts, money, reports | shown as «در دست توسعه», cannot be opened, no figure | - |
| Settings: texts of the shop, people and rights, audit trail, own account | works | `settings.write`, `staff.manage`, `roles.manage`, `audit.read` |

## Rules and trouble

| Case | Answer |
|---|---|
| A buying price is not in the answer | Its field is not shown. It is never shown as 0 |
| Price | Typed and shown in toman, sent in rials as text; Persian and Latin digits, with or without separators. A fraction is refused, not rounded |
| Somebody else saved meanwhile (409 `VERSION_CONFLICT`) | What was typed stays; the person chooses to load the new version |
| Making a product | First a draft with name and address. Each part of the form then saves itself, so a lost connection never leaves an unclear half |
| Stock: the answer gets lost | It may be done all the same. The numbers are locked and «بررسی دوباره» sends exactly the same request with the same `Idempotency-Key`: nothing is booked twice. Only an answer of the store room itself (done, 409, 422) ends the doubt; 429 or 403 do not |
| An order has changed since it was opened (409), or the answer to a step is lost | The order is read again before anything can be pressed again, and the page shows where it stands now. A step goes one stage and names the version, so it cannot be done twice |
| Cancelling an order whose payment nobody knows (`PAYMENT_UNKNOWN`) | Only then a second question says what it means to cancel without an answer. It is never offered beforehand |
| A paid order is cancelled | The page says how much is owed. It does not say that the money went back: the panel cannot do that yet |
| `payments` is null | The person may not see payments. That is not said as "no payment" |
| Text of a search | May be a name or a phone. It stays out of the address of the page; the log of the API and the access log of Nginx keep only the path |
| Count | Each number is kept with the stock the system had when it was counted. What was sold or moved since is not applied and must be counted again |
| A price is typed but not saved | The product cannot be published, and the page says why |
| A variant that a colleague has changed meanwhile | Only the touched fields are sent; the others follow the server |
| Publishing | Offered when the server says nothing is missing (`missing`); the list on the side is that of the server |
| Picture | Made smaller in the browser, sent, then asked for until it is ready. A failed one says why |
| No connection, slow server | A sentence and «دوباره»; what was typed stays |
| An unknown error | Its request id is shown, to find it in the log |
| Leaving a form with unsaved text | The browser, the menu, Escape, the cross and a click beside a window ask first. «انصراف» does not |

## Accepted when

| # | Case | Proof |
|---|---|---|
| 1 | From the link of the first owner to a product with picture, price and stock that a customer sees in the shop; taken back, it is gone | `apps/admin/e2e/flow.cjs` |
| 2 | Somebody without `costs.read` sees no buying price and no page they may not open | same |
| 3 | A sensitive change asks for the code, says when it is wrong, and is then done; a conflict loses nothing, in the form, in a variant and in the settings | same |
| 3a | A lost answer books once, also when the next try is refused at the door; another person in the same browser changes nothing; an ended session keeps the text; an unsaved price keeps the product back; goods that move during a count are not overwritten | same |
| 4 | Every page at 1440, 1366, 1280, 1000 and 390 pixels: nothing wider than the screen, no error in the console, no invented figure | `apps/admin/e2e/pages.cjs` |
| 5 | Folded menu, submenus, keyboard and drawer on a phone | same |
| 5a | A way of sending made in the panel, an order of a customer, its steps with a tracking code that the customer sees; a cancelled paid order puts its goods back once and shows what is owed; no answer of the gateway; a lost answer to a step; what the store room and somebody without `customers.pii` see | `apps/admin/e2e/orders.cjs` |
| 6 | Money, digits, dates | `apps/admin/test/*.test.ts` |
