# 0010: Stock and price history are kept by the database
Proposed, 2026-12-27. Waiting for the owner (D-33).

**Context.** Stock changes come from the panel, Excel, stocktaking and, from Phase 4, orders. If every one of them must remember to write both the ledger and the number, one day one will forget.
**Decision.**
1. `inventory_movements` is the only way to change stock. A trigger adds the row to `stock_levels.on_hand` and writes the balance after it into the row. The runtime role has no right to write `on_hand`.
2. The ledger only grows: no edit, no delete. A mistake is corrected with a new row and its reason.
3. Every change carries an `operation_id`, unique per variant. A repeated request or a restarted import changes nothing.
4. `price_history` is written by a trigger on `product_variants`, with the person and reason that the transaction names. It only grows too.
5. Reservations of Phase 4 stay a conditional update of `reserved`, as in [CONCURRENCY_AND_IDEMPOTENCY.md](../CONCURRENCY_AND_IDEMPOTENCY.md).

**Stocktaking.** One count is open at a time. The difference is measured against the stock at the moment of counting, and the last ledger row is noted. If the stock of a line moved after that, the line is not applied until it is counted again.
**Other ways.** Application code only: shorter, but nothing stops a forgotten path. A sum over the ledger at each read: always right, but no row to lock for the last item in stock.
**Cost.** Logic in two triggers that Prisma does not show; the migration, the schema draft and the tests describe it. A movement locks its stock row, so changes of one variant wait for each other. That is wanted.
**Checked so far.** The draft ran in an embedded PostgreSQL with one connection: [check-schema.mjs](../database/check-schema.mjs). Behaviour under parallel load is acceptance test A-04.
