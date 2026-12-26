# Security architecture

Status: design. The Phase 1 parts (database roles, validation, headers, CORS, limits, timeouts, redaction, logging) are implemented and tested locally; see [ENGINEERING_COMPLIANCE_MATRIX.md](ENGINEERING_COMPLIANCE_MATRIX.md). The rest is not implemented. Verification target: OWASP ASVS Level 2 for the parts we use, plus the OWASP API Security Top 10.
Threats are in [THREAT_MODEL.md](THREAT_MODEL.md). Numbers below are proposed starting values, kept in configuration.

## 1. Principles

1. The server decides price, discount, stock, payment status, identity and permission. Client values are requests.
2. Deny by default: an endpoint without an explicit access rule fails a startup test.
3. Test doubles (fake SMS, fake gateway) live in separate modules, and the application refuses to start in production if one is selected.
4. There is no universal code, hidden login or debug switch in any environment.

## 2. Customer sign-in

| Control | Value |
|---|---|
| Code | 6 random digits from a cryptographic generator, valid 2 minutes, single use |
| Storage | HMAC with a server secret, in Redis with expiry. Never logged |
| Wrong attempts | 5 per code, then the code is void |
| Resend | After 60 s; 5 per phone per hour, 10 per day |
| Per IP and global | Limits and a daily SMS spending alarm, to stop SMS pumping |
| Answer | Same text and similar timing for known and unknown numbers |
| Session | 256-bit random token; only its SHA-256 is stored. 30 days, 14 idle |

The current design shows 5 digits; moving to 6 changes the OTP screen by one box.

## 3. Staff sign-in

- Invitation only. Password of 12 or more characters, checked against a common-password list, hashed with Argon2id (starting at 64 MiB, 3 passes, tuned on the real server).
- TOTP is mandatory, with ten single-use recovery codes stored as hashes. The TOTP secret is encrypted.
- Session: 12 hours, 30 minutes idle. Refund approval, role changes and exports need MFA from the last 10 minutes.
- Five failures start a growing delay per account and per IP. A permanent lock is avoided, because an attacker could use it to lock staff out.
- Suspending a person or changing a role revokes their sessions at once.
- MFA reset needs another owner, or a documented server-side command. **Two owner accounts are recommended.**

## 4. Sessions, cookies, CSRF

| | Shop | Admin |
|---|---|---|
| Cookie | `__Host-fsid` | `__Host-fadm` |
| Flags | HttpOnly, Secure, SameSite=Lax | HttpOnly, Secure, SameSite=Strict |
| Host | shop domain | admin subdomain |

- `__Host-` cookies cannot be shared between the subdomains.
- State-changing requests need an allow-listed `Origin` and a CSRF token header. Subdomains count as the same site, so SameSite alone is not enough.
- The gateway callback is the only exception; it relies on server verification.
- The session id changes at sign-in and at MFA.
- No tokens in `localStorage`.

## 5. Authorisation

- Guards run in order: session, account status, permission, then ownership.
- Ownership is part of the query (`WHERE id = $1 AND customer_id = $2`), so forgetting an `if` cannot leak a record.
- Tests go through every customer and staff route with the wrong identity.

## 6. Input, output, transport

| Risk | Control |
|---|---|
| Mass assignment | DTO allow-list; unknown fields rejected |
| SQL injection | Prisma parameters; `$queryRawUnsafe` banned by lint |
| XSS | React escaping; CMS content is structured blocks, not raw HTML; strict CSP with no inline script |
| CORS | Exact allow-list; normally same-origin, so none is needed |
| SSRF | Outgoing calls only to configured provider hosts; no user-supplied URLs are fetched |
| Open redirect | `next` accepts local paths only (S-11) |
| Headers | HSTS, CSP, `nosniff`, `Referrer-Policy`, `frame-ancestors 'none'`, `Permissions-Policy` with location for self only |
| Large requests | 100 KB JSON limit; separate limit for uploads; timeouts |
| Errors | Stable code and request id only |

The map needs `connect-src` and `worker-src` entries in the CSP, defined and tested in Phase 6.

## 7. Uploads

Staff only at launch. JPEG, PNG and WebP up to 10 MB and 40 megapixels, checked by content rather than name. Every file is re-encoded and gets a random name.
SVG is refused. Files are served from a separate path or host with `nosniff`. Customer photos for returns come later, under the same rules plus a malware scan.

## 8. Rate limits (Redis, shared by all processes)

| Group | Start value |
|---|---|
| Public read | 120 per minute per IP |
| OTP request, verify | See section 2 |
| Staff sign-in | 10 per 15 minutes per IP |
| Checkout | 10 per minute per customer |
| Coupon attempts | 10 per 10 minutes per customer |
| Map proxy | 30 per minute per session, plus a daily quota |

Many Iranian mobile users share one IP, so per-IP limits stay generous and per-phone or per-session limits do the real work.
If Redis is down, sign-in, OTP and checkout refuse requests; browsing continues.

## 9. Secrets and data

- Secrets come from the host's secret store or a root-only file, never the repository, image or frontend bundle. `gitleaks` runs in CI and before commits. Each environment has its own keys, with a written rotation procedure.
- Backups and the TOTP secrets are encrypted; phone and address columns are protected by access control and disk encryption. Application-level encryption of phones would break search and is not proposed for launch.
- Card data never touches our servers. Only the masked number returned by the gateway is kept.
- Logs drop cookies, authorisation headers, codes, tokens, addresses and full phone numbers. A test checks this.

| Data | Kept for (proposal, needs legal confirmation) |
|---|---|
| Orders, payments, invoices | As tax law requires |
| Closed customer account | Personal fields anonymised, except those legally needed on orders |
| Security events | 12 months |
| Audit log | 24 months or longer |
| Guest carts | 30 days |

## 10. Audit and detection

- Audit rows are written in the same transaction as the change and cannot be updated or deleted by the application. A daily copy goes to separate storage.
- Alerts: repeated MFA failures, new staff device, role change, bulk export, unusual refunds, OTP spike, payment amount mismatch, unknown payment result older than 30 minutes.

## 11. Supply chain and infrastructure

- Lockfile installs only, exact versions, `npm audit` and image scanning in CI with a written exception process, weekly update pull requests.
- Containers run as non-root with a read-only file system. PostgreSQL and Redis are on a private network only. SSH by key.
- The admin subdomain can also be limited by IP or VPN. Recommended if staff work from fixed places.
- Backups follow [DATABASE_DESIGN.md](DATABASE_DESIGN.md), with a restore test before launch and every quarter.

## 12. Order of fixes for today's findings

| Finding | Fixed in |
|---|---|
| S-01, S-02, S-10, S-11 | Phase 2 (server), Phase 6 (storefront) |
| S-03, S-04, S-05, S-07 | Phase 4 (server), Phase 6 (storefront) |
| S-06 | Phase 1.1: `back/` is not used by anything, does not start by itself and no longer crashes. Removal: decision D-21 |
| S-08 | Phase 4, with the Neshan module |
| S-09 | First step of Phase 1 |
| S-12 | Phase 1 (Nginx, API), completed in Phase 7 |

**Until Phase 6 is finished, the current storefront must not be published as a working shop.**
