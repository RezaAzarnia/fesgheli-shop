# 0010: Stock and price history are kept by the database
Approved by the owner on 2026-12-27 on condition of an independent review. Reviewed the same day on PostgreSQL 18.7 with up to 40 connections; the findings are worked in.

**Context.** Stock changes come from the panel, Excel, stocktaking and, from Phase 4, orders. If every one of them must remember to write both the ledger and the number, one day one will forget.
**Decision.**
1. `inventory_movements` is the only way to change stock. A trigger adds the row to `stock_levels.on_hand` and writes the balance after it into the row. The runtime role has no right to write `on_hand`.
2. The ledger only grows: no edit, no delete. A mistake is corrected with a new row and its reason.
3. Every change carries an `operation_id`, unique per variant. A repeated request or a restarted import changes nothing. The trigger looks for the repeat itself, under the lock of the stock row: `ON CONFLICT DO NOTHING` (Prisma: `skipDuplicates`) would otherwise change the stock without a ledger row. For a correction by hand the header `Idempotency-Key` is required and is the `operation_id`; the same key with other content answers 409.
4. `price_history` is written by a trigger on `product_variants`, with the person and reason that the transaction names. It only grows too.
5. One shared function writes movements, ordered by `variant_id`: in another order two operations over the same goods deadlock (4 of 10 in the test, 0 of 100 when ordered). It also names the person and the reason for the price history.
6. `UPDATE (low_stock_threshold)` is the only right of the runtime role on `stock_levels` in Phase 3; it also allows `SELECT … FOR UPDATE`.
7. A daily job compares the ledger with the stock and reports a difference.
8. Reservations of Phase 4 stay a conditional update of `reserved`, as in [CONCURRENCY_AND_IDEMPOTENCY.md](../CONCURRENCY_AND_IDEMPOTENCY.md). A sale of reserved goods lowers `reserved` first, in the same transaction.

**Stocktaking.** One count is open at a time. The difference is measured against the stock at the moment of counting, and the last ledger row is noted. If the stock of a line moved after that, the line is not applied until it is counted again. For a count by Excel the stock is noted at the first download. A stocktake is applied once, in one transaction: lock the stocktake, lock the stock rows in order as a statement of its own, compare, write with the id of the stocktake as `operation_id`, set `APPLIED`. Lines left out are listed for a new count.
**Other ways.** Application code only: shorter, but nothing stops a forgotten path. A sum over the ledger at each read: always right, but no row to lock for the last item in stock.
**Cost.** Logic in two triggers that Prisma does not show; the migration, the schema draft and the tests describe it. A movement locks its stock row, so changes of one variant wait for each other. That is wanted.
**Checked so far.** By the reviewer: 10,000 random operations over 40 connections, no stock below zero and no drift; every way around the ledger was refused to the runtime role. The final code (package 4): 10,000 random movements over 10 connections in the acceptance test A-04, ledger and stock equal, nothing below zero. Added on the way: every variant gets its stock row by a trigger when it is made, so there is always a row to lock; the columns for orders and buying prices come with the modules that need them.
