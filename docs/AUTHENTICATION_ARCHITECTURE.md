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
  A->>R: check 8 limits, count, store HMAC of the code (one script)
  A->>S: send code, 5 s limit
  A-->>B: 202 {challenge}, the same for every number
  B->>A: POST /auth/otp/verify {phone, challenge, code}
  A->>R: compare, count, delete (one script)
  A->>D: customer + session + event (one transaction)
  A-->>B: cookie, customer, CSRF token
```

| Rule | Value |
|---|---|
| Code | 6 digits from `crypto.randomInt`, 2 minutes, one use, 5 attempts |
| Stored | Only an HMAC bound to the number and the challenge; no readable number in Redis |
| Challenge | 256 random bits, returned to the browser that asked. A code works only with its own challenge, so a stranger's wrong codes or new requests do not spoil the owner's code |
| New code | After 60 s; 5 per hour and 10 per day per number, of these 4 and 7 from one address, and 3 more for an address that has not asked yet; 60 unconfirmed per hour per address (IPv6: /64), 240 per IPv6 /48 |
| Known browser | After a sign-in the browser gets a signed, dated mark for this number (`__Host-fkb`, 180 days, checked on the server). It opens nothing. The number's known browsers share a second set of counts, for number, address and network, so strangers cannot use up the owner's |
| Whole shop, per day | `SMS_DAILY_LIMIT` messages (2,000). Warning at half. The last 20 % are kept for known browsers; above that 503 and a critical event |
| Whole shop, per hour | At most an eighth of the strangers' share (200) may be **unconfirmed**. A code that is used takes its message back out of this count |
| Puzzle | From 20, 50 and 100 unconfirmed an hour in the shop, 5, 15 and 30 from one address, or 3 and 6 a day for one number from other addresses: 428 `PUZZLE_REQUIRED` with 16, 18 or 20 zero bits (`OTP_PUZZLE_BITS`). Bound to the number, 5 minutes, once. Never for known browsers. At the last step of the shop an address with 15 unconfirmed messages (IPv6 /48: 30) gets 429, at the second one with 5 the hardest puzzle. Reasons: [ADR 0008](adr/0008-sms-abuse.md) |
| Provider down | Five messages in a row without an answer: sending pauses for 30 s, then one message is the test; nobody's limits are used, staff are told. A message that was certainly not sent costs nothing |
| Alerts | `sms_abuse_suspected`, `sms_hourly_limit`, `sms_daily_limit`, `sms_half_of_daily_limit`, `sms_provider_down`, `otp_number_used_up` (once a day for a number): a security event and a log line "security alert", once an hour. Sending them to a phone comes with monitoring, Phase 7 |
| Sent as a job | No: the code would have to be stored readable in the queue |

The address limits are generous on purpose: many customers of one mobile operator share an address.

### Lifecycle sheet P2-01: one-time code

| Question | Answer |
|---|---|
| Actors, precondition | Anyone with an Iranian mobile number. No account needed: the first valid code creates it |
| States | none → waiting → used, expired or locked. The last three are final and look the same from outside |
| Forbidden | Used or locked → waiting. There is no command for it |
| Owner of the data | Redis, for 2 minutes. Losing Redis means asking again |
| Parallel requests | 10 requests: one message. 15 correct answers at once: one session. 12 wrong ones: locked after 5 |
| Redis down | 503. No code is accepted |
| PostgreSQL down after the code was used | 503, no session, the code stays used. The customer asks for a new one |
| SMS certainly not sent | 503 `SMS_UNAVAILABLE`, code void, a new try at once; hourly and daily counts stay |
| SMS result unknown | 202 and the code stays valid, because the message may arrive. Never sent twice by itself |
| Blocked customer | Learns it only after a correct code (`ACCOUNT_BLOCKED`), so strangers learn nothing |
| Not covered | SIM swap: [THREAT_MODEL.md](THREAT_MODEL.md), T-09. An attacker with strong computers and many addresses can still keep **new** customers waiting: each hour, and after the seventh hour for the rest of the day. Many addresses together can still use up the day's codes of one number for unknown browsers |

## 2. SMS adapter (P2-02)

`SmsProvider` has one method. A real adapter must map each provider error to `TEMPORARY`, `PERMANENT` or `UNKNOWN`; only `TEMPORARY` is tried once more.

| `SMS_PROVIDER` | Behaviour |
|---|---|
| `none` (default) | Sends nothing and says so |
| `sandbox` | Writes to a private local file. The configuration refuses it in production, and its constructor refuses again |

There is no fixed code in any environment. **No real provider is connected**: decision D-06. Delivery status arrives with the message log in Phase 4, because it depends on the provider's reports.

## 3. Staff: e-mail and password, a second factor by choice

Decision and reasons: [ADR 0016](adr/0016-second-factor-by-choice.md).

```mermaid
sequenceDiagram
  participant B as Admin panel
  participant A as API
  B->>A: POST /admin/auth/login {email, password}
  alt second factor off (the usual case)
    A-->>B: cookie, CSRF token
  else turned on by this person
    A-->>B: ticket, 5 minutes, no session
    B->>A: POST /admin/auth/mfa {ticket, code}
    A-->>B: cookie, CSRF token
  end
  Note over B,A: later, before a sensitive action
  A-->>B: 403 REAUTH_REQUIRED
  B->>A: POST /admin/auth/reauth {password} or {code}
  A-->>B: new cookie, new CSRF token
```

| Rule | Value |
|---|---|
| Password | 12 to 128 characters; refused if common (1,174 long ones from the NCSC list), repeated, a sequence, or mostly the person's or shop's name. No forced symbols, no periodic change |
| Hash | Argon2id from Node itself: 64 MiB, 3 passes, 1 lane. An older setting is renewed at sign-in. At most 2 at once and 40 waiting, so a flood cannot use up the memory |
| Proof before sensitive work | From the last 10 minutes. The account decides which one: the password, or a code where the second factor is on; the password is then refused |
| Second factor | TOTP (RFC 6238), off until the person turns it on in "my account". `mfa_enrolled_at` alone says that it is on: a secret without a first right code opens nothing and locks nobody out. Turning it on ends the other sessions; turning it off needs a code in the same request and is reported. Each step is accepted once. Secret encrypted with AES-256-GCM, bound to the person |
| Recovery | 10 codes, each once, stored as HMAC. Use is reported |
| Failed sign-ins | From the 5th at one address: 1, 2, 4, 8, 15 minutes. From the 50th for one account from all unknown browsers: the same. A browser that signed in before (`__Host-fka`) has its own count and is not kept out; its mark ends with the next password change. 10 sign-ins per 15 minutes per address, 200 per IPv6 /48. Never a permanent lock |
| Codes and repeated passwords | 5 codes per ticket, 10 tries per 15 minutes per person, counted apart for sign-in, sign-in from a known browser, and confirming inside a session. Reaching a limit is a critical event |
| Same answer | Wrong password, unknown, invited and suspended accounts: same text, similar time |

### Lifecycle sheet P2-03: staff account

| Question | Answer |
|---|---|
| Created | By an owner's invitation, or by the server command for the first owner. Never by registration |
| States | `INVITED` → `ACTIVE` → `SUSPENDED`; any → `INVITED` through "reset access" |
| Forbidden | `ACTIVE` without a password, a second factor without its secret (CHECKs in the database); changing yourself; a change by someone who is no longer an owner; deleting |
| Invitation | Link with a 256-bit token, 48 hours, one use, shown once to the owner. Only its hash is stored. The first browser that opens it owns it (`__Host-fset`); another one gets "invalid link" and causes a critical event. A browser without the cookie first gets it with 409 `SETUP_RETRY`, and nothing is bound: a lost answer locks nobody out |
| Return after suspension | Only through "reset access": password, second factor and codes are removed, the person sets a new password |
| Parallel | All staff changes take one lock and check the actor again inside. Two owners who suspend each other: one stays |
| Changed during the sign-in | The row is locked and looked at again before the session is made. Suspended, a new password or a second factor in between: 401 `LOGIN_EXPIRED`, no session |
| Stale page | `version` differs: 409 |
| Session effect | Role change, suspension, reset and password change end all sessions in the same transaction |
| Not covered | Whoever opens the link first can use it. Hand it over privately; if the invited person sees "invalid link", use "reset access" |

### First owner, and lost access of the only owner

On the server, with the API's environment:

```
node dist/staff/create-owner-cli.js --email owner@example.com --name "Full Name"
node dist/staff/create-owner-cli.js --email owner@example.com --reset
```

It prints a one-time link, sets no password, refuses a second first owner, and leaves an audit entry; `--reset` also a critical event. On the shop's own PC these are `owner.cmd` and `owner-reset.cmd`. **Invite a second owner right after launch.**

## 4. Contract for the interfaces

No screen changed in Phase 2. The storefront joins in Phase 6, the admin panel in Phase 5. The exact schema is `apps/api/openapi.json`.

| Situation | Answer | What the screen does |
|---|---|---|
| Page opens | `GET /auth/session` or `/admin/me` | Loading, then name or sign-in. Keep the CSRF token in memory only |
| Any change | Header `X-CSRF-Token` | Without it: 403 `CSRF_REFUSED`, read the session again and repeat once |
| Code requested | 202 with `challenge`, `resendAfterSeconds` | Keep `challenge` in memory and send it with the code. Countdown, then "send again"; use the newest challenge |
| Too many | 429 with `Retry-After` | Show the waiting time |
| Signs of abuse | 428 `PUZZLE_REQUIRED` with `puzzle`, `bits` | Count n up from 0 until SHA-256("puzzle.n") starts with that many zero bits, in a worker; send the same request with `puzzle` and `solution`. Show "checking", ask the customer nothing |
| Code refused | 401 `OTP_INVALID` | "The code is wrong or has expired", field stays open |
| Blocked | 403 `ACCOUNT_BLOCKED` | Contact support |
| SMS or service out | 503 `SMS_UNAVAILABLE`, `UNAVAILABLE` | "Try again in a few minutes", keep what was typed |
| Session ended | 401 `UNAUTHENTICATED` | Sign-in, then back to the same page. `next` accepts local paths only |
| Setup page opens | 409 `SETUP_RETRY` from `setup/info` | Send the same request once more, not two at a time |
| Staff ticket too old | 401 `LOGIN_EXPIRED` | Back to the password step |
| Staff code wrong or used | 401 `MFA_INVALID` | Wait for the next code |
| Repeated password wrong | 401 `PASSWORD_WRONG` | Said in the same window; the session goes on |
| Sensitive action | 403 `REAUTH_REQUIRED` | Ask for the password, or for a code if `mfaEnabled` in `/admin/me`, then repeat the action |
| No permission | 403 `FORBIDDEN` | "You do not have access". The menu hides it by `permissions` from `/admin/me`; the API decides anyway |
| Someone else was faster | 409 `VERSION_CONFLICT` | Load again |

The present OTP screen has five boxes; it needs six in Phase 6.
