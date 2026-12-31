# Module sheet: the daily business

Code: `apps/api/src/business/` and `apps/api/src/orders/`. Decisions: [ADR 0018](../adr/0018-daily-business.md), D-09, D-27, D-29, D-43.

## 1. Suppliers, purchases, expenses

| Question | Answer |
|---|---|
| Supplier | Name (once), phone, note. Never deleted, only switched off: purchases name it |
| Purchase | 1 to 200 lines of variant and quantity, day, supplier and invoice number optional. Recorded when the goods are there: stock goes up in the same transaction. Number `BUY-1001` upwards |
| Prices of a purchase | For all lines or for none. With them the buying price of the variants becomes the moving average. Only with `costs.write`; seen only with `costs.read` |
| Taking back | The whole purchase, once, with a reason. Refused if fewer goods are free than were bought. One with prices only with `costs.write` |
| Expense | Day, kind, title, amount. May be corrected; taken back instead of deleted, with a reason |

| Trouble | Answer |
|---|---|
| Sent twice, answer lost | The same `Idempotency-Key`: the same purchase or expense. Other content: 409 `KEY_REUSED` |
| Two purchases of one variant at once | The second waits for the lock of the stock and averages with the first |
| Two people take it back at once | One does; the other gets 409 `INVALID_STATE` |
| Goods were sold since | 409 `NOT_ENOUGH_STOCK` with the lines; nothing changes. The person corrects the stock by hand |
| A day in the future, or before 2020 | 422 |

| Route | Who |
|---|---|
| `/admin/suppliers`, `/admin/purchases`, `…/{id}/void` | `purchases.manage` |
| `/admin/expenses`, `…/{id}`, `…/{id}/void` | `expenses.manage` |
| `GET /admin/goods?q` (choosing goods; stock only with `inventory.read`) | `catalog.read` |

Accepted when: the average is right for known, unknown and empty stock; two purchases at once give the same average as one after the other; a repeat changes nothing; taking back restores stock and buying price; no figure of cost reaches a person without the right, nor the audit trail.
