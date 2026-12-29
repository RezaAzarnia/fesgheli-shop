# 0015: Excel and counting in one request, without jobs
Decided on 2026-12-29 after the owner's order to fit the shop to its size. Replaces points 2, 3, 5, 7 and 9 of [0012](0012-excel.md); the others stay.

**Context.** 0012 planned jobs, stored files, a state for each import and an open stocktaking with lines. This shop has some hundred variants and one or two people who change them. The dangers are the same as before: a hostile file, a wrong column, a sale in the middle of the work, a figure somebody may not see.
**Decision.**
1. **Check, then apply, with the same file.** The check answers with a line for each row and writes nothing. It also gives a mark, made by the server from the file, the plan of changes and the present state. Applying sends the same file and that mark. The server reads and checks again under locks; if anything differs, nothing is written and the new report comes back. Nothing is stored between the two.
2. **One transaction** for the whole file, with the stock through the ledger. The mark is also the operation of the ledger, so the same file sent twice changes the stock once.
3. The file is read in the API process, in a thread of its own with a memory limit that is stopped after a few seconds. One file at a time in each process. Limits: 2 MB, 30 MB unpacked, 2,000 rows, 30 columns.
4. **Only goods that exist**, recognised by SKU: price, former price, buying price, barcode, stock. New goods are made in the panel, where choosing colours and sizes makes the variants. Import of new goods can follow after the launch.
5. **Stock** in a file is the counted amount. The export carries the stock of its moment in a second column; if the goods moved since, the row is refused and has to be counted again.
6. **Counting in the panel** is one operation: for each line the counted amount and the stock that was shown. A line whose stock has moved is refused with the others left untouched. A line without a difference is remembered as counted.

**Reviewed** independently on 2026-12-29 (commit `c2c3e65`): one P1, four P2, six P3; all repaired but one, which is accepted: between export and import only the number is compared, so one sale and one receipt of the same size in between go unnoticed. The stock is right then all the same, if the count was.

**Other ways.** The plan of 0012: right for ten times the size, and nobody here would use what it adds. Applying at once without a check: one wrong column would be live.
**Cost.** A count that takes a whole day is done category by category. A larger file must be split. If files ever need minutes, the job queue is there.
