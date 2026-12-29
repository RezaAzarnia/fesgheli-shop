# Module sheet: stock and its ledger

Code: `apps/api/src/inventory/`. Decision: [ADR 0010](../adr/0010-stock-kept-by-the-ledger.md). Counting and Excel: [excel-and-count.md](excel-and-count.md). Reservations come with Phase 4.

## Life

| Question | Answer |
|---|---|
| Created | Every variant has a stock row from its first moment, made by a trigger, with 0. `counted` is false until its first movement or its first count, also one that finds nothing |
| Changed | Only by a new row in the ledger. The database then changes the number itself; the program has no right to do it |
| Reasons by hand | `INITIAL` first count, `RECEIPT` goods that came in, `ADJUSTMENT` correction, `DAMAGE` loss. `SALE`, `RETURN` and `COUNT` are written only by their own modules |
| Read | `inventory.read`. No buying price is in any answer |
| Deleted | Never. A mistake is corrected by another row |
| Low stock | A limit per variant, 3 unless changed. "Low" is from 1 to the limit, "out" is 0. Goods for sale come first |
| Kept | As long as the shop: docs/DATA_LIFECYCLE_POLICY.md |

## Rules

| Rule | Kept by |
|---|---|
| Stock is never below zero, nor below what is reserved | Check in the database: 409 `NOT_ENOUGH_STOCK` with the lines |
| The sum of the ledger is the stock | Trigger; a job compares both every night and reports a difference to a person |
| A correction and a loss name a person and say why | Check in the database, and 422 before |
| `INITIAL` only while the variant has no row yet | Trigger, under the lock of the stock row: 409 `ALREADY_COUNTED` |
| `RECEIPT` and `INITIAL` only add, `DAMAGE` only takes away | Check in the database, and 422 before |
| Ledger rows are neither changed nor deleted | Trigger and rights |

## Trouble

| Case | Answer |
|---|---|
| The same request twice, also at the same moment | `Idempotency-Key` is required. One set of rows; the second answer is the same, with `repeated: true` |
| The same key with other content, or by someone else | 409 `KEY_REUSED`, nothing changes |
| One of 200 lines is not possible | None is written; the answer names every line that fails |
| Two people correct the same goods at once | One after the other. The number is a difference, so none is lost. Who sends `expectedOnHand` gets 409 `STOCK_MOVED` if it is no longer right |
| Two corrections over the same goods in another order | No deadlock: rows are always taken in the order of their id |
| Unknown variant | 422 `UNKNOWN` at its line |
| A variant that is switched off or whose product is archived | Allowed: the goods still lie in the store room |
| Ledger and stock differ | The nightly job fails for good and waits for a person; nothing is corrected by itself |

## Accepted when

| # | Criterion | Test |
|---|---|---|
| 1 | A-04: 10,000 random movements over parallel connections: ledger equals stock, nothing below zero | `auth/inventory.test.ts` |
| 2 | A-05: writing the stock, changing or deleting the ledger is refused by the database | same |
| 3 | A-06: one correction sent 20 times at once is one row | same |
| 4 | The same key with other content changes nothing | same |
| 5 | Lists for low and out of stock agree with the numbers, page by page | same |
| 6 | A forced difference is found by the job, and healthy stock is not | same |
| 7 | Only `inventory.adjust` can change, only `inventory.read` can see | `auth/access.test.ts` |
