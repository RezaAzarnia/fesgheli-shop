# Concurrency and idempotency

## 1. Tools, in order of preference

1. **A database constraint**: unique key, CHECK, exclusion. It cannot be bypassed by a code path someone forgot.
2. **One conditional statement**: `UPDATE stock_levels SET reserved = reserved + $q WHERE variant_id = $v AND on_hand - reserved >= $q`. No row changed means refused.
3. **Row lock** (`SELECT ... FOR UPDATE`) when a rule spans rows. Rows are locked in id order, so two carts cannot deadlock.
4. **`version` column** when a person edits a form: a stale save gets 409.
5. **Redis script** for short-lived counters and codes. **Never the only protection for money or stock.**

Isolation stays at READ COMMITTED with the tools above. Deadlock and serialization errors (`40P01`, `40001`) are retried at most three times, and only when the transaction has no outside effect.

## 2. Operations at risk

| Operation | Parallel or repeated request | Protection | Phase |
|---|---|---|---|
| Rate limit | Many processes | Atomic script. **Tested** | 1 |
| Taking jobs | Several workers | pg-boss row locks. **Tested: 3 workers, 150 jobs, each once** | 1.1 |
| OTP check | 50 parallel tries | One script: count, compare, delete. **Pattern tested** | 2 |
| Stock correction | Double click, retry after a lost answer | `Idempotency-Key`; the ledger itself remembers the operation. Same key and content: same answer. Anything else: 409 | 3 |
| Checkout | Double click, retry after a lost answer | `Idempotency-Key` + hash of the request, unique per customer. Same key and content: same order. Different content: 409. **Tested: 20 at once** | 4 |
| Last item in stock | Web and in-store at once | Lock on the stock rows in the order of their ids, look again, reserve; `no_oversell` CHECK. **Tested: 10 buyers, one piece** | 4 |
| Payment callback | 20 copies at once | Lock on the order, unique provider reference, one success per order. **Tested: 20 returns** | 4 |
| Reservation expiry against payment | Same moment | Both lock the order row; the second sees the final state. Paid but expired goes to review. **Tested** | 4 |
| Refund | Two approvers | Lock on the payment; sum of refunds checked; unique key | 4 |
| Goods receipt | Form sent twice | Lock on the purchase; received ≤ ordered CHECK; cost average in the same transaction | 3 |
| Coupon | Last use | Lock on the coupon row | 4 |
| SMS | Retry after a timeout | Unique `dedupe_key`; `UNKNOWN` is not resent automatically | 2, 4 |
| Publishing the homepage | Two editors | `version`; the published version is switched in one update | 5 |

## 3. Jobs

A job is written in the same transaction as its cause, so neither can exist without the other. Delivery is **at least once**: every handler must accept a repeat. Details: [BACKGROUND_JOB_ARCHITECTURE.md](BACKGROUND_JOB_ARCHITECTURE.md).
For an outside call the handler marks the work before the call and records the result after it. If it dies in between, the item becomes `UNKNOWN`, not "send again".

## 4. Server stops half-way

| Moment | Result |
|---|---|
| Before commit | Nothing happened; the client retries with the same key |
| After commit, before the answer | The same key returns the stored answer |
| After payment, before our record | Reconciliation asks the provider and finishes the order |
| PostgreSQL killed | Committed data survives. Tested locally by killing the server process |
