# Module sheet: from the cart to the delivered order

Code: `apps/api/src/orders/`. Decisions: [ADR 0017](../adr/0017-orders-and-payments.md), D-08, D-10, D-16, D-28.

## Life

| Question | Answer |
|---|---|
| Cart | One per customer, or one per browser for a guest: cookie `__Host-fcart` with a random token, of which only the hash is stored. Begins with the first line. After sign-in the guest cart is put into the customer's cart (the larger quantity of a line counts; the customer's own lines first, then the newest of the guest, up to 30) and the cookie ends. A failure here never stops the sign-in |
| Line of a cart | Variant, quantity 1 to 10, and the price the customer last saw. The cart holds no goods back. Name, price and stock are read afresh for every answer |
| Cart ends | Its lines go into the order. A guest's after 30 days without a change, a customer's after 180: job `carts.cleanup` |
| Address | Of one customer, at most 20. The order keeps a copy, so changing or deleting an address changes no order |
| Shipping method | Name, note, fixed price, optional "free from", optional province or city. Written by `settings.write`. Never deleted, only switched off. **None is made by us: until the owner makes one, the checkout says that it is not open yet** |
| Order | Made by a signed-in customer from their own cart. Number `FES-100001` upwards. Never deleted. Names, prices, address and method are copies of that moment |
| Reservation | One per line of an order, for 15 minutes (D-08). It raises `stock_levels.reserved` by a trigger; the application has no right to write that column |
| Payment attempt | One open at a time. Amount from the order |

## States of an order

| From | To | By | What happens to the goods |
|---|---|---|---|
| (new) | `PENDING_PAYMENT` | customer | reserved |
| `PENDING_PAYMENT` | `PAID` | the gateway confirmed to the server | reservation used, stock down (`SALE`) |
| `PENDING_PAYMENT` | `EXPIRED` | job, after the gateway said "not paid" | released |
| `PENDING_PAYMENT` | `CANCELLED` | customer, or staff with a reason, after the gateway said "not paid" | released |
| `PENDING_PAYMENT` | `PAYMENT_REVIEW` | the gateway has not given an answer for an hour, or gave another amount | stay reserved |
| `EXPIRED`, `CANCELLED` (never paid) | `PAYMENT_REVIEW` | money arrived late | nothing: they are free |
| `PAYMENT_REVIEW` | `PAID` | `orders.cancel` holder presses «accept», only with a confirmed payment of the whole amount and goods in stock | reservation used if still held, stock down |
| `PAYMENT_REVIEW` | `CANCELLED` | `orders.cancel` with a reason, after the gateway was asked once more; with no answer the person must say so expressly | released if held; money received is marked as owed |
| `PAID` | `PROCESSING` | `orders.fulfil` | |
| `PROCESSING` | `SHIPPED` | `orders.fulfil`, tracking code optional | |
| `SHIPPED` | `DELIVERED` | `orders.fulfil` | |
| `PAID`, `PROCESSING` | `CANCELLED` | `orders.cancel` with a reason | back into stock (`RETURN`); what was received is marked as owed |

An order in review whose reservation is still held becomes `PAID` by itself as soon as the gateway confirms the whole amount: the job goes on asking for a day, and staff can ask at once.

Any other step: 409 `INVALID_STATE` from the program, and a trigger refuses it in the database. Every step writes one line of history with who did it. `PACKED` of the first plan is left out: a small shop packs and sends in one go.

## States of a payment attempt

The four answers of a gateway: [ADR 0017](../adr/0017-orders-and-payments.md), 5.

`CREATED` → `REDIRECTED` (the gateway gave a token) → `SUCCEEDED`, `FAILED` or `CANCELLED`. No answer leaves it `REDIRECTED`; it is asked again. `FAILED` and `CANCELLED` may still become `SUCCEEDED` when the gateway says so later: money is never ignored. A second paid attempt of one order becomes `SURPLUS` and its amount is owed to the customer.

## Trouble

| Case | Answer |
|---|---|
| Two buyers for the last piece | One order; the other gets 409 `OUT_OF_STOCK` with the line |
| The button pressed twice, an answer lost | The same `Idempotency-Key`: the same order. The same key with other content: 409 `KEY_REUSED` |
| Price, free shipping or method changed since the page was shown | 409 `PRICE_CHANGED`; nothing is made, the page shows the new total |
| A line is not for sale any more | It stays in the cart, marked, and does not count in the total; ordering is refused until it is removed |
| An address or order of somebody else | 404, as if it did not exist |
| Many unpaid orders to hold goods back | At most 3 unpaid orders per customer, 10 pieces a line, 30 lines |
| The gateway cannot be reached when the order is made | The order stands, the customer may start the payment again within the time |
| The customer returns twenty times, or never | Each return asks the gateway. The first confirmation counts; the job asks for those who never return |
| Payment and end of time at the same moment | Both lock the order; the second sees the result of the first |
| The server stops after the payment | The job finds the open attempt and asks |
| The gateway confirms another amount | `PAYMENT_REVIEW`, never `PAID` |
| The order ended while somebody was on the payment page, and they never came back | The job asks once more an hour after the end, also when the staff ended it; money found then goes to `PAYMENT_REVIEW`. A gateway without an answer is asked every hour for a day, then a person gets the order, once. If that person cancels it, they must say expressly that there is no answer, and a new day of looking begins |
| The customer paid in the last second, and the gateway is still at it | Until the last look, half a minute after the end, the shop says «wait» and never «buy again» |
| The customer leaves the payment page without a decision | The gateway answers "pending": the shop offers the same page again. Only without an answer it says that nobody knows |
| An answer was lost, and then other goods are ordered at the same total | The shop makes the key from the goods too, so it is a new order |
| Job fails for good | A person decides (`afterFailure: 'person'`) |

No outside call is made inside a transaction: ask first, then lock the order, look again, write. Locks always in the order of ADR 0017, 3. Placing an order locks the customer first, looks for the key, and only then looks at the cart, which a repeat finds empty. The key is compared with a hash of the request alone.

## Access

| Route | Who |
|---|---|
| `GET /cart`, `PUT`/`DELETE /cart/items/{variantId}` | guest or customer, own cart only |
| `GET`, `PUT /me`; `/me/addresses…` | customer |
| `GET /checkout?addressId&methodId`, `POST /checkout/orders` | customer |
| `GET /me/orders`, `/me/orders/{number}`; `POST …/cancel`, `…/payment`, `…/payment/check` | customer, own orders only |
| `/payments/test-gateway/{token}` | whoever has the token; exists only with `PAYMENT_PROVIDER=sandbox`, which production refuses |
| `GET /admin/orders…` | `orders.read`; phone and address in full only with `customers.pii`; payments only with `payments.read` |
| `POST /admin/orders/{id}/steps` | `orders.fulfil`; cancelling and deciding a review `orders.cancel` |
| `POST /admin/orders/{id}/payment/check` | `payments.read` |
| `/admin/shipping-methods` | read `orders.read`, write `settings.write` |

## In the database

`no_oversell`, `totals_add_up`, one success per order, one sale per order and variant, copies and money of an order frozen, history append-only, allowed steps only, every table with its own grants. The buying price is copied into the line for the profit report of phase 5 and is in no answer of this module.

The nightly check (`inventory.check`) also compares `reserved` with the sum of the held reservations and looks for unpaid orders that nobody has settled. Recipient, street, note and coordinates are hidden in logs (`common/redact.ts`).

## Accepted when

| # | Criterion |
|---|---|
| 1 | Ten customers at once for the last piece: one order, nine refusals; `reserved` and `on_hand` right |
| 2 | The same request twenty times at once: one order, one attempt |
| 3 | Twenty returns at once: one success, one sale in the ledger |
| 4 | Browser closed after paying: the job finishes the order |
| 5 | Nobody pays: after the time the goods are free again |
| 6 | No answer from the gateway: the order is neither lost nor released, and after an hour a person sees it |
| 7 | Late money: `PAYMENT_REVIEW`; stock untouched until a person decides |
| 8 | Cancelled after payment: stock back exactly once |
| 9 | Customer A cannot see, change or pay anything of customer B |
| 10 | Whatever the browser sends, price and total come from the database |
| 11 | Ledger, reservations and orders agree after a random mix of all of it |
