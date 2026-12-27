# 0012: Excel in and out
Proposed, 2026-12-27. Waiting for the owner (D-33).

**Context.** Goods, prices, stock and stocktaking must go in and out with Excel. An Excel file is a zip that can be hostile, and a wrong import can damage hundreds of prices.
**Decision.**
1. `read-excel-file` 9 to read and `write-excel-file` 4 to write: both MIT, by the same author, maintained in 2026. `exceljs` had no release for years.
2. Reading happens in the worker, never in a request. Limits: 5 MB, 50 MB unpacked, 5,000 rows, a time limit.
3. **Two steps.** First a check that changes nothing and lists every faulty row with its column and what to do. Then a person confirms. Rows with faults are left out and can be downloaded.
4. Goods are recognised by SKU. An empty cell means "leave as it is", never "delete" or zero.
5. New goods arrive as drafts. Prices are read in toman and stored in rial.
6. Rights are checked by column, at the upload and again at the run: prices need `prices.write`, stock `inventory.adjust`, buying prices `costs.write`.
7. Each row has its own `operation_id` made from the job and the row, so a run that stopped goes on without doing anything twice. The job has `afterFailure: 'person'`.
8. Formulas are not run: the stored value is read. In exports, text that begins with `=`, `+`, `-`, `@` is written as text.
9. The file is deleted after 7 days; the report stays.

**Other ways.** CSV only: simple, but Excel breaks Persian text and long barcodes in it. Import at once without a check: one wrong column would be live.
**Cost.** Two small libraries. Their versions are checked again before installation.
