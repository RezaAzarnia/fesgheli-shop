# Module sheet: stocktaking

Code: `apps/api/src/stocktakes/`. Requirement: D-36, A-16. Counting is done in the panel, in Excel, or both at once.

## Life

| Question | Answer |
|---|---|
| Created | By a person with `inventory.adjust`, for everything or one category. The list holds goods that are for sale or in stock. One stocktaking is open at a time |
| Counted | A line keeps the number, who counted, when, and the stock and last movement of that moment. Counting again replaces it; it can be taken back |
| Applied | Each difference becomes a ledger row with the reason `COUNT`. A line nobody counted changes nothing |
| Cancelled | Nothing changes |
| Forbidden | Any change after it was applied or cancelled |
| Deleted | Never |

## Rules

| Rule | Kept by |
|---|---|
| The difference is measured against the stock at the moment of counting | `on_hand_then`, read under the lock of the stock |
| For Excel that moment is the download | Each row of the list carries the number of the last movement; the stock of that moment is read from the ledger, never from the file |
| A line whose goods moved after the count is not applied until it is counted again | Compared under the lock. Applying then answers 409 `RECOUNT` with the number of lines, unless the person says to leave them out |
| Only one open | Unique index: 409 `STOCKTAKE_OPEN` |
| Applied once | The operation in the ledger is the id of the stocktaking |
| Stock never below what is reserved | As everywhere: 409 `NOT_ENOUGH_STOCK` |

## Trouble

| Case | Answer |
|---|---|
| A sale in the middle of the counting | Before the count of its line: no matter. After it: the line is marked |
| Two people count the same line | The later one counts; a file does not overwrite a line that was counted after the file was checked |
| Applying twice, also at the same moment | One set of rows, the same answer |
| The goods are not on the list | 422 `NOT_IN_LIST` |

## Accepted when

| # | Criterion | Test |
|---|---|---|
| 1 | A-16: stock changes while people count in the panel and in Excel: no change is lost | `auth/stocktakes.test.ts` |
| 2 | Applied by twenty requests at once: one set of rows | same |
| 3 | Uncounted lines stay as they are | same |
| 4 | Only `inventory.adjust` changes, only `inventory.read` sees | `auth/access.test.ts` |
