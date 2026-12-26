# Authentication

Built in Phase 2. Code: `apps/api/src/auth` (customers), `apps/api/src/staff` (staff), `src/access` (guard, cookies). Tests: `apps/api/test/auth`.
Sessions in detail: [SESSION_AND_DEVICE_MANAGEMENT.md](SESSION_AND_DEVICE_MANAGEMENT.md). Who may do what: [AUTHORIZATION_ARCHITECTURE.md](AUTHORIZATION_ARCHITECTURE.md).

Customers and staff are two separate systems: tables, cookies, addresses, limits and code paths. Nothing can turn a customer into staff.

## 1. Customer: code by SMS

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant R as Redis
  participant S as SMS provider
  participant D as PostgreSQL
  B->>A: POST /auth/otp/request {phone}
  A->>R: check 5 limits, count, store HMAC of the code (one script)
  A->>S: send code, 5 s limit
  A-->>B: 202, the same for every number
  B->>A: POST /auth/otp/verify {phone, code}
  A->>R: compare, count, delete (one script)
  A->>D: customer + session + event (one transaction)
  A-->>B: cookie, customer, CSRF token
```

| Rule | Value |
|---|---|
| Code | 6 digits from `crypto.randomInt`, 2 minutes, one use, 5 attempts |
| Stored | Only an HMAC bound to the number; the Redis key holds an HMAC of the number |
| New code | After 60 s; 5 per hour and 10 per day per number; 60 per hour per address |
| Whole shop | `SMS_DAILY_LIMIT` messages a day (2,000), then 503 and a critical security event |
| Sent as a job | No: the code would have to be stored readable in the queue |

The address limits are generous on purpose: many customers of one mobile operator share an address.

### Lifecycle sheet P2-01: one-time code

| Question | Answer |
|---|---|
| Actors, precondition | Anyone with an Iranian mobile number. No account needed: the first valid code creates it |
| States | none → waiting → used, expired, replaced or locked. The last four are final and look the same from outside |
| Forbidden | Used or locked → waiting. There is no command for it |
| Owner of the data | Redis, for 2 minutes. Losing Redis means asking again |
| Parallel requests | 10 requests: one message. 15 correct answers at once: one session. 12 wrong ones: locked after 5 |
| Redis down | 503. No code is accepted |
| PostgreSQL down after the code was used | 503, no session, the code stays used. The customer asks for a new one |
| SMS certainly not sent | 503 `SMS_UNAVAILABLE`, code void, a new try at once; hourly and daily counts stay |
| SMS result unknown | 202 and the code stays valid, because the message may arrive. Never sent twice by itself |
| Blocked customer | Learns it only after a correct code (`ACCOUNT_BLOCKED`), so strangers learn nothing |
| Not covered | SIM swap: [THREAT_MODEL.md](THREAT_MODEL.md), T-09 |

## 2. SMS adapter (P2-02)

`SmsProvider` has one method. A real adapter must map each provider error to `TEMPORARY`, `PERMANENT` or `UNKNOWN`; only `TEMPORARY` is tried once more.

| `SMS_PROVIDER` | Behaviour |
|---|---|
| `none` (default) | Sends nothing and says so |
| `sandbox` | Writes to a private local file. The configuration refuses it in production, and its constructor refuses again |

There is no fixed code in any environment. **No real provider is connected**: decision D-06. Delivery status arrives with the message log in Phase 4, because it depends on the provider's reports.

## 3. Staff: password and second factor

```mermaid
sequenceDiagram
  participant B as Admin panel
  participant A as API
  B->>A: POST /admin/auth/login {email, password}
  A-->>B: ticket, 5 minutes, no session
  B->>A: POST /admin/auth/mfa {ticket, code}
  A-->>B: cookie, CSRF token
  Note over B,A: later, before a sensitive action
  A-->>B: 403 REAUTH_REQUIRED
  B->>A: POST /admin/auth/reauth {code}
  A-->>B: new cookie, new CSRF token
```

| Rule | Value |
|---|---|
| Password | 12 to 128 characters; refused if common (1,174 long ones from the NCSC list), repeated, a sequence, or mostly the person's or shop's name. No forced symbols, no periodic change |
| Hash | Argon2id from Node itself: 64 MiB, 3 passes, 1 lane. An older setting is renewed at sign-in. At most 4 at once, so a flood cannot use up the memory |
| Second factor | TOTP (RFC 6238), mandatory. Each step is accepted once. Secret encrypted with AES-256-GCM, bound to the person |
| Recovery | 10 codes, each once, stored as HMAC. Use is reported |
| Failed sign-ins | From the 5th at one address: 1, 2, 4, 8, 15 minutes. From the 50th for one account from everywhere: the same. 10 per 15 minutes per address. Never a permanent lock |
| Codes | 5 per ticket, 10 per 15 minutes per person |
| Same answer | Wrong password, unknown, invited and suspended accounts: same text, similar time |

### Lifecycle sheet P2-03: staff account

| Question | Answer |
|---|---|
| Created | By an owner's invitation, or by the server command for the first owner. Never by registration |
| States | `INVITED` → `ACTIVE` → `SUSPENDED`; any → `INVITED` through "reset access" |
| Forbidden | `ACTIVE` without password and second factor (CHECK in the database); changing yourself; a change by someone who is no longer an owner; deleting |
| Invitation | Link with a 256-bit token, 48 hours, one use, shown once to the owner. Only its hash is stored |
| Return after suspension | Only through "reset access": everything secret is made new |
| Parallel | All staff changes take one lock and check the actor again inside. Two owners who suspend each other: one stays |
| Stale page | `version` differs: 409 |
| Session effect | Role change, suspension, reset and password change end all sessions in the same transaction |
| Not covered | Two invited people cannot use one link, but whoever gets the link first can use it. Hand it over privately |

### First owner, and lost access of the only owner

On the server, with the API's environment:

```
node dist/staff/create-owner-cli.js --email owner@example.com --name "Full Name"
node dist/staff/create-owner-cli.js --email owner@example.com --reset
```

It prints a one-time link, sets no password, refuses a second first owner, and leaves an audit entry; `--reset` also a critical event. **Invite a second owner right after launch.**

## 4. Contract for the interfaces

No screen changed in Phase 2. The storefront joins in Phase 6, the admin panel in Phase 5. The exact schema is `apps/api/openapi.json`.

| Situation | Answer | What the screen does |
|---|---|---|
| Page opens | `GET /auth/session` or `/admin/me` | Loading, then name or sign-in. Keep the CSRF token in memory only |
| Any change | Header `X-CSRF-Token` | Without it: 403 `CSRF_REFUSED`, read the session again and repeat once |
| Code requested | 202 with `resendAfterSeconds` | Countdown, then "send again" |
| Too many | 429 with `Retry-After` | Show the waiting time |
| Code refused | 401 `OTP_INVALID` | "The code is wrong or has expired", field stays open |
| Blocked | 403 `ACCOUNT_BLOCKED` | Contact support |
| SMS or service out | 503 `SMS_UNAVAILABLE`, `UNAVAILABLE` | "Try again in a few minutes", keep what was typed |
| Session ended | 401 `UNAUTHENTICATED` | Sign-in, then back to the same page. `next` accepts local paths only |
| Staff ticket too old | 401 `LOGIN_EXPIRED` | Back to the password step |
| Staff code wrong or used | 401 `MFA_INVALID` | Wait for the next code |
| Sensitive action | 403 `REAUTH_REQUIRED` | Ask for a code, then repeat the action |
| No permission | 403 `FORBIDDEN` | "You do not have access". The menu hides it by `permissions` from `/admin/me`; the API decides anyway |
| Someone else was faster | 409 `VERSION_CONFLICT` | Load again |

The present OTP screen has five boxes; it needs six in Phase 6.
