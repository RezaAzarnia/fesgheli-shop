# Data retention and privacy

How long data stays, and what customers can ask for. Life and states of each kind of data: [DATA_LIFECYCLE_POLICY.md](DATA_LIFECYCLE_POLICY.md).

**The periods are proposals. Orders, invoices and customer data need the confirmation of your accountant and lawyer (D-23). Until then nothing of that kind is deleted automatically.**

## 1. Classes

| Class | Examples | Who sees it | Handling |
|---|---|---|---|
| Secret | Passwords, codes, tokens, keys | Nobody | Hashed, HMAC or encrypted; never in logs, answers or the audit trail |
| Personal | Phone, name, address, orders of a person | The customer; staff with `customers.pii` | Masked by default, `no-store`, not in logs |
| Internal | Costs, profit, stock history, audit | Staff with the permission | Never in public answers |
| Public | Products, pages | Everyone | |

## 2. Collect little

- Sign-in needs a phone number and nothing else. Name and address are asked when an order needs them.
- No national id, birth date of the child, or location history. "Use my location" is used once for the address and not stored by itself.
- Address and browser of a session are kept only so that the person can recognise a device. The list shows a shortened address.
- Card data never reaches us.

## 3. Periods

| Data | Kept (proposal) | Removed by |
|---|---|---|
| One-time code | 2 minutes | Expires in Redis |
| Session | 90 days after its end, to recognise a stolen token | `auth.cleanup`, daily. **Built and tested** |
| Customer | While active | Request, see 4 |
| Staff account | Always; suspended, not deleted | Nobody: the audit trail refers to it |
| Guest cart, customer cart | 30 days, 180 days without activity | `carts.cleanup`, daily. **Built and tested** |
| Order, payment, refund, invoice, expense | Tax period, **not confirmed** | Nobody until D-23 |
| Price history, stock ledger | Always | Nobody |
| Stock reservation | With its order: it explains the stock | Nobody |
| SMS text and number | 12 months | Job in Phase 4 |
| Content version | 24 months, older than the last 20 | Job in Phase 5 |
| Audit trail | 24 months or longer | Maintenance role only, Phase 7 |
| Security event | 12 months | Maintenance role only, Phase 7 |
| Excel files | 7 days | Job in Phase 3 |
| Backups | [BACKUP_AND_DISASTER_RECOVERY.md](BACKUP_AND_DISASTER_RECOVERY.md) | |

## 4. Requests of a customer

| Request | Answer | State |
|---|---|---|
| See my data, take it along | Export of profile, addresses, orders, reviews as a file, after a fresh code | Phase 6 |
| Correct it | Account page; a new phone number needs a new code | Phase 6 |
| Close my account | Sessions end; name, phone, addresses and session data are removed or replaced; status `ANONYMIZED`. Orders stay with what the law requires | Phase 6. The status exists in the database |
| Stop advertising | At once; checked again when a message is sent | Phase 4 |

Consent: only for advertising, off by default, with its time in `marketing_consent_at`. Order messages need none.

A deletion asks for a fresh code, waits 7 days so that a thief cannot destroy an account, and leaves a security event without personal data.
A closed account cannot be restored. Backups still contain it until they expire; after a restore the closing is repeated from the list of events.
