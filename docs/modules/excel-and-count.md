# Module: Excel and counting

Decision: [ADR 0015](../adr/0015-simple-excel-and-count.md). Code: `apps/api/src/excel`, `countStock` in `src/inventory/ledger.ts`. The rules of stock are in [inventory.md](inventory.md), of prices in [products.md](products.md).

## Operations

| Route | Right | What it does |
|---|---|---|
| `GET /admin/excel/products` | `catalog.import` | A file with every variant that is not archived, all or of one category. Stock only with `inventory.read`, buying price only with `costs.read` |
| `POST /admin/excel/products/check` | `catalog.import` | Reads the file, writes nothing, answers with a line for each change and fault, and a mark |
| `POST /admin/excel/products/apply?mark=` | `catalog.import` | The same file again. `applied: true`, or the new report with `applied: false` and nothing written. Needs a proof of identity of the last ten minutes (`REAUTH_REQUIRED`), however small the file: a rule that everybody can remember (D-40) |
| `POST /admin/inventory/counts` | `inventory.adjust` | Up to 500 lines of `{variantId, counted, expectedOnHand}` with an `Idempotency-Key` |

Each column needs its right as well: prices `prices.write`, buying price `costs.read` and `costs.write`, barcode `catalog.write`, counted stock `inventory.adjust`. A changed value without it is a fault of the row. A value in the buying price column is then always a fault, also when it is right: the answer must not tell whether a guess was right.

## The file

First sheet, names of the columns in the first row, in any order: کد کالا, قیمت (تومان), قیمت قبلی (تومان), قیمت خرید (تومان), بارکد, موجودی شمرده‌شده, موجودی هنگام خروجی. Other columns are ignored and named in the answer. Empty means "leave as it is"; 0 as the former price removes it. Persian digits and thousands separators are understood.

- **Whole file refused** (422, field `file`): `NOT_EXCEL`, `TOO_LARGE` unpacked, `TOO_MANY_ROWS`, `TOO_MANY_COLUMNS`, `TOO_SLOW`, `NO_SKU_COLUMN`, `DOUBLE_COLUMN`, `EMPTY`. Above 2 MB 413, another type 415, while another file is read 503.
- **Fault of a row**: the row is left out, the others can be applied. `NO_SKU`, `UNKNOWN`, `DUPLICATE` (both rows), `ARCHIVED`, `NOT_A_NUMBER`, `RANGE`, `FORMER_NOT_HIGHER`, `BARCODE`, `BARCODE_TAKEN`, `NOT_ALLOWED`, `NO_STOCK_AT_EXPORT`, `MOVED`, `RESERVED`, `FORMULA_WITHOUT_RESULT`.
- **Warning** `jump`: a price five times as high or a fifth, a former or buying price of five times the price. Often rials instead of tomans.

## States

Nothing is kept between check and apply. The mark is made from the file, the person, each planned change and fault, and the version of each variant and its stock. Whatever changes in between changes the mark.

A count is one transaction for the lines that fit. `COUNTED`: the difference is in the ledger with the reason COUNT, or there was none and `counted_at` remembers it. `MOVED`, `RESERVED` (fewer than are promised to orders), `UNKNOWN`: nothing was done for this line. Its present stock comes back, to count again.

Forbidden: a change without a check; a change of goods that were archived or changed since; creating or deleting goods; stock without the ledger.

## Parallel and repeated

Locks in the order of the whole program: products, variants, stock. The same mark twice: the second waits, finds the first in the audit trail and answers `repeated: true`. The same key of a count twice: the ledger answers. The panel sends more than 500 lines in parts; each part keeps its content and key until it is answered (`apps/admin/src/lib/count-run.ts`), and the lines that the store room refused stay marked in this browser, also when the page is closed, until they are counted anew. A sale during a count waits for it or makes the line `MOVED`. A request that was answered with "too long" is rolled back, not finished in silence.

## Dangers

- **A hostile file.** Sizes are added up from the directory of the archive before anything is unpacked, and no output grows beyond them. Reading runs in a thread with 256 MB that is stopped after 8 seconds; formulas are never calculated, only their stored results are read.
- **Buying prices**: not in the file, the report or the audit trail for those without the right.
- **Values that begin with "="** are written as text cells, which Excel does not calculate.

## Data life

The file is never stored. The audit trail keeps who, when, the digest of the file, and which fields of which SKU changed; the price history and the ledger keep the figures.

## Accepted when

| Criterion | Test |
|---|---|
| A-15 within the limits of ADR 0015: broken rows, formulas and too many rows are reported row by row; nothing changes before the consent | `auth/excel.test.ts`, `unit/workbook.test.ts` |
| A-16: a count while the stock moves loses nothing, from the panel and from Excel | `auth/inventory.test.ts`, `auth/excel.test.ts` |
| An exported file sent back unchanged changes nothing | `auth/excel.test.ts` |
| D-40: applying a file needs the recent factor, one price does not | `auth/excel.test.ts`, `apps/admin/e2e/flow.cjs` |
| D-39: no buying price without the right | `auth/excel.test.ts` |

A-17 for Excel has no object any more: there is no job that could be interrupted; the transaction is written wholly or not at all.
