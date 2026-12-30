# Sessions and devices

Built in Phase 2: `apps/api/src/auth/session-rules.ts`, `customer-sessions.ts`, `src/staff/staff-sessions.ts`. Tables: `customer_sessions`, `staff_sessions`.

## 1. Model

Each browser or device that signs in gets its own row and its own 256-bit random token. The cookie holds the token; the database holds only its SHA-256.
There are **no refresh tokens and no JWT** ([ADR 0006](adr/0006-opaque-sessions.md)): one opaque token is checked on every request, so revocation works at once.

| Stored | Purpose |
|---|---|
| `id` | Shown in the device list and used to end a session. Useless as a credential |
| `created_at`, `last_seen_at`, `expires_at` | Age, idle limit, absolute limit. `last_seen_at` is written at most once a minute |
| `revoked_at`, `revoked_reason` | Ordinary sign-out against a security event |
| `ip`, `user_agent` | Only a hint for the person reading the list |

A device id, user agent or IP **sent by the client is never proof of identity**. It cannot keep a session alive or skip OTP or MFA.

## 2. Limits by sensitivity

| | Customer | Staff |
|---|---|---|
| Absolute, idle | 30 days, 14 days | 12 hours, 30 minutes |
| At the same time | 10; the oldest ends | 3; the oldest ends, with a security event |
| Second factor | OTP is the sign-in | By choice. The password or the code again, within 10 minutes, for refunds, roles, exports |
| Cookie | `__Host-fsid`, Lax | `__Host-fadm`, Strict, other host |

A second mark, `__Host-fkb` or `__Host-fka`, says only "this browser has signed in to this account before". It is no session and opens nothing: [AUTHENTICATION_ARCHITECTURE.md](AUTHENTICATION_ARCHITECTURE.md).

## 3. States

`ACTIVE` → `EXPIRED` or `REVOKED`. Both are final: a session is never revived, a new sign-in makes a new one.

| Event | Effect |
|---|---|
| Sign-in | New token and new row; an earlier session of this browser ends (`LOGOUT`). This stops session fixation |
| Identity proved again (staff) | New token, same end time; the old one ends as `ROTATED` |
| Sign out | This row ends and the cookie is cleared |
| Sign out everywhere | All rows end, the current one included, and also a sign-in that is being saved at that moment |
| End one device from the list | Allowed only for the owner's own rows; another id gives 404 |
| Customer blocked | All sessions end in the same transaction |
| Phone changed | All other sessions end. Phase 6 |
| Password or role changed, suspended | All sessions of that person end in the same transaction |
| Expired token used | 401, cookie cleared |
| Ended token used | 401 |
| **Rotated token used**, however late | 401, all sessions of the person end, critical security event: the token was copied. Each token does this once; afterwards it is worthless, or its holder could sign the person out for ever |
| Database down | 503. A session is never accepted without a check |
| Two requests during rotation | The old token may still read for 10 seconds, so an open tab raises no false alarm. A write with it counts as theft |
| A network loss swallows the new cookie | The next request looks like theft and ends everything. Safe and rare; the person signs in again |

## 4. Device list

The customer and staff account pages show browser, system, approximate time and "this device", with "end" and "end all". The IP is shown to the account's owner only in shortened form.

## 5. Why customers have no rotation in between

Rotating while browsing needs the answer to arrive. On mobile networks answers get lost, and each loss would sign the customer out everywhere. A customer's token changes at each sign-in; the 14-day idle limit and the device list limit the damage of a stolen one.

## 6. Rules in the database

A trigger refuses to revive a session, move its end later or change its token. `staff_sessions.mfa_verified_at` is mandatory: it is the time of the last proof of identity (the password, or the code where the second factor is on), so no staff session exists without one.

## 7. Tests

`test/auth/customer.test.ts`, `staff.test.ts`, `database.test.ts`: two devices, end one, end all, absolute and idle limits, fixation, forged tokens, reuse after rotation, parallel sign-ins and the limit, another person's session id, restart of the API, PostgreSQL and Redis down.
