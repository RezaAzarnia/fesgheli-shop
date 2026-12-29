# Module sheet: Excel in and out

Code: `apps/api/src/data-jobs/`. Decision: [ADR 0012](../adr/0012-excel.md). Counting with Excel uses the same steps, see [stocktaking](stocktaking.md).

## Life

```mermaid
stateDiagram-v2
  [*] --> UPLOADED: file received
  UPLOADED --> CHECKED: the worker has looked at every row
  UPLOADED --> FAILED: not a readable file
  CHECKED --> RUNNING: a person confirms
  CHECKED --> CANCELLED: a person, or after 7 days
  RUNNING --> DONE: written, in one transaction
  RUNNING --> FAILED: rights lost, or an unknown fault
  [*] --> RUNNING: export asked for
```

| Question | Answer |
|---|---|
| Who | `catalog.import` for goods and exports. Confirming also needs the right for what the file changes: `prices.write`, `costs.write`, `inventory.adjust` |
| Where the file lies | In the database, beside its job: no folder that a web server could give away, and the backup holds both or neither |
| Forbidden | Every step backwards; confirming twice changes nothing the second time; confirming a file without a single good row |
| Kept | File and rows 7 days, the report as long as the shop. The report never holds a buying price |
| After a failure | The check may run again. The writing waits for a person: [jobs](../BACKGROUND_JOB_ARCHITECTURE.md) |

## The file

The first sheet, the first row with the names of the columns. The names are Persian, `sheet.ts` has the only list; an export has the same columns, so it can be changed and sent back. An unknown column is a fault of the file, because its content would otherwise be lost without a word.

| Row | Meaning |
|---|---|
| The SKU is known | Changes price, former price, buying price, barcode, stock. An empty cell leaves the value as it is; 0 as former price takes it away. Name, colour and the like may stand there but must be the present ones: they are changed in the panel |
| The SKU is unknown or empty | A variant of a new product. Rows with the same address are one product. It arrives as a draft whose size nobody has checked |

## Rules

| Rule | Kept by |
|---|---|
| Nothing changes before a person confirms | The check only reads |
| A row that changed after the check is reported, not written | Version and stock of the check are compared under the lock |
| Everything or nothing after a crash | One transaction that also marks the job as done |
| A new product with one faulty row is left out as a whole | `check.ts` |
| A SKU, barcode or colour and size of one product twice in the file is a fault of both rows | `check.ts` |
| Rights count at the check, at the confirmation and at the run | The worker reads the rights of the person who confirmed again |
| Whoever may not write buying prices learns nothing about them | Every value in that column is a fault, right or wrong |
| Stock moves only through the ledger | `moveStock`; the operation is the id of the job, so a repeat is refused by the database too |
| Formulas are not run | Only the stored value is read; exports hold text as text |

## Limits

5 MB, 50 MB unpacked, counted while unpacking; 5,000 rows, 60 columns; a thread of its own with 256 MB and 30 seconds; 10 uploads a minute. An export holds at most 50,000 rows.

## Trouble

| Case | Answer |
|---|---|
| Not an Excel file, damaged, password, too large inside | FAILED with `NOT_READABLE` or `TOO_LARGE`; the API keeps running |
| 5,001 rows | FAILED with `TOO_MANY_ROWS`; nothing is cut off silently |
| The worker stops in the middle | The database undoes everything; the next attempt starts afresh |
| Two people confirm at once | One of them starts it, both see the same job |
| The person who confirmed was suspended meanwhile | FAILED with `NO_RIGHT`; nothing is written |

## Accepted when

| # | Criterion | Test |
|---|---|---|
| 1 | A-15: a file with faulty rows, a formula and 5,001 rows: a report for each row, no change before the confirmation | `auth/data-jobs.test.ts` |
| 2 | A-17: a worker stopped in the middle of the writing: the next one finishes, nothing is there twice | same |
| 3 | What is exported and sent back unchanged changes nothing | same |
| 4 | A price or stock changed between check and run stays | same |
| 5 | Zip bomb, false zip, one cell far out: FAILED, and the process lives | `unit/excel.test.ts` |
| 6 | Buying prices in no answer, report or file without the right | same as 1 |
| 7 | Each route only with its right | `auth/access.test.ts` |
