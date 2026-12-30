# Security architecture

Status: sections 1 to 6 and 8 are built and tested locally for sign-in and staff (Phases 1 and 2); the rest comes with its module, see [ENGINEERING_COMPLIANCE_MATRIX.md](ENGINEERING_COMPLIANCE_MATRIX.md). Verification target: OWASP ASVS Level 2 for the parts we use, plus the OWASP API Security Top 10.
Threats are in [THREAT_MODEL.md](THREAT_MODEL.md). Numbers below are proposed starting values, kept in configuration.

## 1. Principles

1. The server decides price, discount, stock, payment status, identity and permission. Client values are requests.
2. Deny by default: an endpoint without an explicit access rule fails a startup test.
3. Test doubles (fake SMS, fake gateway) live in separate modules, and the application refuses to start in production if one is selected.
4. There is no universal code, hidden login or debug switch in any environment.

## 2. Customer sign-in, 3. Staff sign-in

Values, flows and failure behaviour: [AUTHENTICATION_ARCHITECTURE.md](AUTHENTICATION_ARCHITECTURE.md).

## 4. Sessions, cookies, CSRF

| | Shop | Admin |
|---|---|---|
| Cookie | `__Host-fsid` | `__Host-fadm` |
| Flags | HttpOnly, Secure, SameSite=Lax | HttpOnly, Secure, SameSite=Strict |
| Host | shop domain | admin subdomain |

- `__Host-` cookies cannot be shared between the subdomains.
- State-changing requests need an allow-listed `Origin` and a CSRF token header. Subdomains count as the same site, so SameSite alone is not enough.
- The gateway callback is the only exception; it relies on server verification.
- The session token changes at sign-in and at each repeated proof of identity.
- No tokens in `localStorage`.

## 5. Authorisation

[AUTHORIZATION_ARCHITECTURE.md](AUTHORIZATION_ARCHITECTURE.md) and [PERMISSION_MATRIX.md](PERMISSION_MATRIX.md).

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
| Reading the goods: `GET` of products, categories, collections, redirects and shop texts | 120 in 10 seconds per IP (`SHOP_READS_PER_10_SECONDS`) |
| Everything else, the panel, sign-in and unknown paths too | 120 per minute per IP (`RATE_LIMIT_PER_MINUTE`); sensitive routes have their own lower limit besides |
| OTP request, verify; staff sign-in | [AUTHENTICATION_ARCHITECTURE.md](AUTHENTICATION_ARCHITECTURE.md) |
| Checkout | 10 per minute per customer |
| Coupon attempts | 10 per 10 minutes per customer |
| Map proxy | 30 per minute per session, plus a daily quota |

Many Iranian mobile users share one IP, so per-IP limits stay generous and per-phone or per-session limits do the real work.

**Why 120 in 10 seconds, and 4 at a time (2026-12-30).** One address spends its whole budget at once with the heaviest questions, 5,000 products are published, and others shop beside it (`test/speed/catalogue.test.ts`, on the development PC). The database has 6 connections for the shop. Without more, 50 questions of one address stood before everybody else's, and on the slower machine of CI 95 % of the others took 668 ms. Now each address has a line of its own and gets 4 answers at a time (`rate-limit/one-line.ts`):

| Budget spent at once | The others, 95 %, one common line | The others, 95 %, a line for each address |
|---|---|---|
| 120 | 146 to 159 ms | 60 ms |
| 200 | 272 ms | 78 ms |
| 1200, the earlier proposal for a minute | 432 ms, for 8 seconds | 117 ms, for 12 seconds |

120 in 10 seconds is 720 a minute, six times the old limit, and enough for the shop: whoever is refused waits at most 10 seconds, and the storefront waits for that by itself, once. A larger number would only help who asks without end. Five attacking addresses together still slow the others to 321 ms: a limit per address does not stop an attack from many, that is the work of the network in front of the server (phase 7). **Hanging up gains nothing.** The independent review of package 9 found that the first line let the next question in as soon as the visitor hung up, while the database still worked on the old one. A turn now ends when the work ends. Measured again with 120 at once: the others, 95 %, 59 ms when the visitor waits for the answers and 39 ms when it hangs up after 15 ms. At most 240 questions of one address wait; more get 429 at once. The line is kept in each process. To be measured again on the real server.
If Redis is down, sign-in, OTP and checkout refuse requests; browsing continues.

**Whose address is it?** The API believes `X-Forwarded-For` only over `TRUST_PROXY_HOPS` steps that all come from `TRUSTED_PROXIES`. Production does not start without both, nor with a network wider than /16 (IPv6 /48). A request that goes around the proxy, or that the proxy sends without the visitor's address, gets 403 `PROXY_REQUIRED` and a log line, so a wrong setting shows at once. Only `/health/*` answers directly. Model for the server: `infra/docker/compose.proxy.yml` and `nginx.conf`, checked behind a real Nginx in CI.

## 9. Secrets and data

- Secrets come from the host's secret store or a root-only file, never the repository, image or frontend bundle. `gitleaks` runs in CI and before commits. Each environment has its own keys, with a written rotation procedure.
- Backups and the TOTP secrets are encrypted; phone and address columns are protected by access control and disk encryption. Application-level encryption of phones would break search and is not proposed for launch.
- Card data never touches our servers. Only the masked number returned by the gateway is kept.
- Logs drop cookies, authorisation headers, codes, tokens, addresses and full phone numbers. A test checks this.

Periods: [DATA_RETENTION_POLICY.md](DATA_RETENTION_POLICY.md).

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
| S-06 | Phase 1.1: isolated and repaired. 2026-12-27: `back/` removed (D-21) |
| S-08 | Phase 4, with the Neshan module |
| S-09 | First step of Phase 1 |
| S-12 | Phase 1 (Nginx, API), completed in Phase 7 |

**Until Phase 6 is finished, the current storefront must not be published as a working shop.**
