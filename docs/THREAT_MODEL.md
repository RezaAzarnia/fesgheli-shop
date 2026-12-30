# Threat model

Scope: the target system in [TARGET_ARCHITECTURE.md](TARGET_ARCHITECTURE.md). Method: STRIDE over trust boundaries, plus shop-specific abuse.
Likelihood and impact are judgements (L, M, H), to be reviewed at the end of each phase.

## 1. What we protect

Customer phone numbers and addresses, orders and invoices, money and refunds, stock accuracy, staff accounts, provider keys (gateway, SMS, map), and the SMS budget.

## 2. Who might attack

Opportunistic bots, fraudulent buyers, a curious signed-in customer, a competitor scraping or holding stock, a dishonest or compromised staff member, and a compromised package.

## 3. Trust boundaries

```mermaid
flowchart LR
  B[Browser: untrusted] -->|1| N[Nginx and API]
  S[Staff browser: untrusted device] -->|2| N
  N -->|3| D[(PostgreSQL, Redis)]
  N -->|4| P[Gateway, SMS, Neshan]
  P -->|5 callback through the browser| N
  O[Developer, CI] -->|6| N
```

## 4. Threats

| ID | Threat | L | I | Main controls | Test |
|---|---|---|---|---|---|
| T-01 | Changing price, discount or total in a request | H | H | Fields not accepted; server pricing | Extra field gives 422; total unchanged |
| T-02 | Faking payment success by URL or callback | H | H | Server verification of amount and order | Forged callback leaves the order unpaid |
| T-03 | Replaying one payment for two orders | M | H | Unique provider reference; attempt bound to order | Same reference twice |
| T-04 | Duplicate callbacks at the same moment | H | H | Row lock, unique index | 20 parallel callbacks, one result |
| T-05 | Two buyers, last item | H | M | Conditional update, CHECK | 50 parallel checkouts, stock 1 |
| T-06 | Reading another customer's order or address (BOLA) | H | H | Ownership in the query, 404 | Route matrix with two customers |
| T-07 | Guessing OTP codes | H | H | 5 attempts, 2 minutes, limits | Sixth attempt fails even if right |
| T-08 | SMS pumping: using our SMS as a weapon or a cost | H | M | Limits per number, address, /48 and shop; hourly budget for unconfirmed messages; puzzle under pressure; reserve for known browsers; pause when the provider fails ([ADR 0008](adr/0008-sms-abuse.md)) | `sms-abuse.test.ts`: attacks from many addresses, all at once, with and without solving |
| T-09 | SIM swap or recycled number | M | M | Session list, sign-out everywhere, notice on new sign-in | Partly accepted, see 5 |
| T-10 | Stolen or phished staff password | M | H | **Accepted by the owner (D-45):** the password alone opens the panel. Against guessing: 12 characters, no common ones, delays, one text for every failure. Against damage: short sessions, the password again before sensitive work, audit, new-device event. Whoever wants more turns the second factor on; recommended for the owner before launch | Delays, wrong and repeated passwords; with the second factor on, the password alone gives nothing |
| T-11 | Customer reaching admin functions | M | H | Separate tables, cookies, host, guards | Customer cookie on all admin routes |
| T-12 | Staff giving themselves more rights | L | H | Only the owner manages roles; audited | Role tests |
| T-13 | Staff refund fraud | M | H | Second person, limits, audit | Self-approval refused |
| T-14 | Staff exporting the customer list | M | H | Separate permission, audit, alert, masked by default | Export without permission |
| T-15 | XSS through CMS, reviews or product text | M | H | Structured blocks, escaping, CSP | Payload set in every text field |
| T-16 | CSRF | M | H | SameSite, Origin, token | Cross-origin POST refused |
| T-17 | Malicious upload | M | H | Type check, re-encode, no SVG, random names | Polyglot, bomb, wrong type |
| T-18 | Holding stock with unpaid orders | M | M | 15-minute hold, limit on open unpaid orders and quantity | Limit test |
| T-19 | Coupon guessing and repeated use | M | M | Rate limit, per-customer limit under a lock | Parallel redemption |
| T-20 | Lost or duplicate order after a network failure | H | M | Idempotency key | Same key twice; same key, other body |
| T-21 | Paid at the bank, but we never hear | M | H | Re-check job, daily reconciliation, review state | Simulated timeout |
| T-22 | Session theft | L | H | HttpOnly, no tokens in storage, revocation | Cookie flags test |
| T-23 | Secret in Git, bundle or logs | M | H | Scanning, redaction, bundle check | CI scan |
| T-24 | Vulnerable or hostile package | M | H | Lockfile, scan, few dependencies, install scripts reviewed | CI |
| T-25 | Crash or overload by crafted requests (S-06, in the map server, went with it) | H | M | Central error handling, size and time limits, health restart | Malformed request set |
| T-26 | Using our map key for free | M | L | Session, limits, cache, quota | Limit test |
| T-27 | Data loss or ransomware | L | H | Offsite, versioned backups, restore tests | Restore drill |
| T-28 | Denying an action | M | M | Append-only audit and history | UPDATE refused by the database |
| T-29 | Keeping staff out by failing their sign-in on purpose | M | M | Delay per address; the account-wide one starts at 50 and ends after 15 minutes; a known browser has its own count | A known browser signs in during an attack |
| T-30 | Stolen database copy | L | H | Tokens hashed, codes HMAC, TOTP secrets encrypted, keys outside the database | Rows searched for secrets |
| T-31 | Reusing a code from the authenticator app | M | H | Each step once | Two sign-ins, one code |
| T-32 | Invitation link read by someone else | L | H | 48 hours, once, bound to the first browser, second opening is a critical event | Link used twice, opened elsewhere |
| T-33 | Test SMS provider or fixed code in production | L | H | Refused by configuration and by the class; no fixed code exists | Start refused |

Tested in Phase 2: T-06 (sessions), T-07, T-08, T-10, T-11, T-12, T-16, T-22, T-28 to T-33. The others wait for their module.

## 5. Risks that remain

| Risk | Why it stays | Decision needed |
|---|---|---|
| **P2, blocks real SMS (D-25).** About five addresses use up the day's 13 codes of one number, so its owner cannot sign in on a **new** device that day | Any limit per number can be filled by others | **Not accepted.** Staff can see it in the security events (`otp_number_used_up`) |
| **P1, blocks real SMS (D-24).** A strong attacker with about ten addresses keeps new customers from signing in: each hour, and after the seventh hour for the rest of the day, every day again. It also costs up to `SMS_DAILY_LIMIT` messages a day | A puzzle costs computing time, which can be bought | **Not accepted.** Watch `sms_hourly_limit`. Next steps: a puzzle that needs memory, a second way to sign in |
| SMS sign-in can be defeated by SIM swap | Expected by customers and easy to use | Accept; no stored cards or wallet limits the damage |
| One server is a single point of failure | Cost and simplicity at launch | Accept with a 4-hour recovery target |
| Large denial-of-service attack | Not solvable on one server | Choose a CDN or host with protection |
| A dishonest owner account | Has every right by definition | Two owners, audit copy outside the server |
| Dependence on the gateway and SMS provider | External | A second provider may follow, thanks to the adapters |
