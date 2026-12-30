# 0017: Orders, reservations and the test gateway
Decided on 2026-12-30 for Phase 4, within the plan the owner approved. Refines TARGET_ARCHITECTURE, sections 5 to 7.

**Context.** One small shop, one parcel per order, no real gateway yet. Money and stock must be right even when requests repeat, cross or stop half-way.
**Decision.**
1. **Fewer states.** `PACKED` is left out: packing and sending are one step here. `DELIVERED` stays the last one.
2. **Reservations move stock by a trigger**, as the ledger does (ADR 0010). The application may insert a reservation and end it once (`HELD` to `CONSUMED` or `RELEASED`); only the trigger writes `stock_levels.reserved`.
3. **One order of locks:** customer, order, variants, stock rows by id (`lockStock`), reservations, ledger. On payment the reservation is used up first and the sale written after it, in one transaction; the other way round the last piece could not be sold.
4. **The order names its movements.** `SALE` has the id of the order as its operation, the return of a cancelled order an id derived from it. `once_per_operation` then allows each only once.
5. **The gateway has four answers:** `PAID` with the amount and a reference, `NOT_PAID` (final), `PENDING` (it answers, nobody has paid), `UNKNOWN` (no usable answer). Goods are released after `NOT_PAID` or `PENDING` at the end of the time, never after `UNKNOWN`. An attempt that never got a token was never shown to anybody and ends without a question.
6. **What was received is written down**, whatever it is. Another amount than the order's never leads to `PAID`, not even by staff. What must be given back is what was received (`refund_due_irr`). Giving it back is Phase 5, and **no real gateway is switched on before that**.
7. **A second payment** of the same order becomes `SURPLUS` and is owed to the customer.
8. **One chain of delayed jobs per order** (`orders.settle`): after 5 minutes, at the end of the time, then every 5 minutes for a day while there is no answer; after an ended order once more an hour later. Each run writes the next one in its own transaction. A schedule for every minute would leave half a million finished jobs a year.
9. **The test gateway is part of the API** behind the same small interface as a real one. It keeps its own table, because the worker is another process. `PAYMENT_PROVIDER` is `none` unless set; production refuses `sandbox` in the settings and again when it is made.
10. **Province from a fixed list, city as text.** A list of cities from memory would lack somebody's town. A shipping method may be limited to one province or city.

**Later, with a real gateway.** Some return with a POST from their own site, which the origin check refuses. Their callback gets a route of its own that believes nothing and only starts a question to the gateway.
**Cost.** The browser learns the result by asking our server, which asks the gateway: one more step than believing the return address, and the only safe one.
