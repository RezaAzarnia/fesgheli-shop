# Sessions and devices

Design for Phase 2. Nothing here is implemented yet. Tables: `customer_sessions`, `staff_sessions`.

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
| Second factor | OTP is the sign-in | TOTP always; again within 10 minutes for refunds, roles, exports |
| Cookie | `__Host-fsid`, Lax | `__Host-fadm`, Strict, other host |

## 3. States

`ACTIVE` → `EXPIRED` or `REVOKED`. Both are final: a session is never revived, a new sign-in makes a new one.

| Event | Effect |
|---|---|
| Sign-in, MFA passed | New token and new row; the earlier token ends (`ROTATED`). This stops session fixation |
| Sign out | This row ends, the cookie is cleared, the push link of this browser is cut |
| Sign out everywhere | All rows end, the current one included |
| End one device from the list | Allowed only for the owner's own rows; another id gives 404 |
| Phone changed | All other sessions end |
| Password or role changed, suspended | All sessions of that person end in the same transaction |
| Expired token used | 401, cookie cleared |
| **Revoked token used** | 401 and a security event. If it ended by rotation, the token was copied: all sessions of the account end and the customer is told |
| Database down | 503. A session is never accepted without a check |
| Two requests during rotation | The old token is accepted for 10 seconds for reads only, so an open tab does not raise a false alarm |

## 4. Device list

The customer and staff account pages show browser, system, approximate time and "this device", with "end" and "end all". The IP is shown to the account's owner only in shortened form.

## 5. Tests required in Phase 2

Two devices at once; ending one leaves the other; end all; expiry and idle limits with a controlled clock; fixation; reuse of a rotated token; role change during a request; another customer's session id; forged and truncated tokens; database failure during the check.
