# 0012: Excel in and out
Approved by the owner on 2026-12-27 on condition of an independent review. Reviewed the same day on PostgreSQL 18.7 with up to 40 connections; the findings are worked in.

**Context.** Goods, prices, stock and stocktaking must go in and out with Excel. An Excel file is a zip that can be hostile, and a wrong import can damage hundreds of prices.
**Decision.**
1. `read-excel-file` 9 to read and `write-excel-file` 4 to write: both MIT, by the same author, maintained in 2026. `exceljs` had no release for years.
2. Reading happens in the worker, never in a request, in a thread of its own with a memory limit that can be stopped. Limits: 5 MB, 50 MB unpacked (counted while reading, not believed), 5,000 rows, a time limit.
3. **Two steps.** First a check that changes nothing and lists every faulty row with its column and what to do. Then a person confirms. Rows with faults are left out and can be downloaded; a new product with one faulty row is left out as a whole. The same SKU twice in a file is a fault.
4. Goods are recognised by SKU. An empty cell means "leave as it is", never "delete" or zero. The stock column is the new amount, not a change.
5. New goods arrive as drafts. Prices are read in toman and stored in rial.
6. Rights are checked by column, at the upload and again at the run: prices need `prices.write`, stock `inventory.adjust`, buying prices `costs.write`. Reports never repeat a buying price, and a file that holds them is given only to holders of `costs.read`.
7. **The run is one transaction.** It locks the rows in order, compares each with the version seen in the check, writes, and marks the job as done in the same commit. A row that changed in between is reported and not written. After a crash nothing has happened, so a new start is safe (measured: 5,000 prices and 5,000 movements in 0.6 s). The job has `afterFailure: 'person'`.
8. Formulas are not run: the stored value is read. In exports, text that begins with `=`, `+`, `-`, `@` is written as text.
9. The file is deleted after 7 days; the report stays.

**Other ways.** CSV only: simple, but Excel breaks Persian text and long barcodes in it. Import at once without a check: one wrong column would be live.
**Cost.** Two small libraries. Their versions are checked again before installation.
