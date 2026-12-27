# Error handling policy

## 1. Classes

| Class | Example | Answer | Retry | Log |
|---|---|---|---|---|
| Client mistake | Bad JSON, unknown field, wrong type | 400, 413, 415, 422 with field names and codes | No | warn |
| Refused | No session, no permission, too many requests | 401, 403, 404, 429 with `Retry-After` | After the wait | warn; security event for staff routes |
| Business conflict | Out of stock, stale version, price changed | 409 with a code | After a new decision by the user | info |
| Temporary | Database, Redis or provider unreachable, timeout | 503 | Yes, with backoff | error |
| Unknown result | Provider timeout after we sent a payment or SMS | `UNKNOWN` state, shown honestly | **Never blindly.** Ask the provider first | error, alert |
| Our bug | Anything unexpected | 500 with only a request id | No | error with a cleaned stack |

One filter produces every answer (`apps/api/src/common/problem.ts`). Provider messages, SQL, paths and rejected values never reach the client.

## 2. When something is down

| Down | Continues | Refused |
|---|---|---|
| Redis | Browsing, meta, liveness | Sign-in, OTP, checkout, any route with its own limit |
| PostgreSQL | Liveness | Everything else; readiness is 503, so the proxy stops sending traffic |
| Payment provider | Shopping, cart, order history | Starting a payment. The order stays open until its reservation ends |
| SMS provider | Everything else | OTP reports a temporary fault. Order messages wait |
| Map | Checkout with a typed address | The map picker |

The API reconnects by itself after an outage. Tested by stopping and starting each service under a running API.

## 3. Calls to outside services (Phases 2 and 4)

| Rule | Value to start with |
|---|---|
| Timeout | Connect 3 s, total 8 s. Payment verify 15 s |
| Retry | Only for safe or idempotent calls: 3 tries, exponential backoff with jitter (1, 4, 16 s) |
| Not retried | 4xx answers, and any payment or SMS call whose result is unknown |
| Idempotency | We send our own reference on every call and store it before calling |
| Limits | A cap on parallel calls per provider and a daily SMS budget |
| Circuit breaker | Only for SMS and map: 5 failures in a row pause calls for 30 s. Not for payment verify: it is retried by reconciliation |
| Hosts | Fixed in configuration. Redirects are not followed |
| Logs | Provider, operation, duration, class, request id. No body, phone or key |
| Monitoring | Failure rate and `UNKNOWN` count per provider, with an alert |

An outside call never happens inside a database transaction: write the intent, commit, call, write the result.

## 4. Correlation

The API creates a request id for each request, returns it as `X-Request-Id` and in every error, and writes it to every log line and audit row. This is the first step of all, so requests refused by CORS, the limiter, the body parser or validation have one too. Bytes that are not a readable request are answered and logged by `common/unreadable.ts`, without their content. An id sent by a client is ignored. Background jobs keep the id of the request that caused them.
