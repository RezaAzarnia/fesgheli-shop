# Notification architecture

The SMS adapter for sign-in codes is built ([AUTHENTICATION_ARCHITECTURE.md](AUTHENTICATION_ARCHITECTURE.md), section 2). Order messages come in Phase 4. **Push is not part of release 1.0**: this document fixes its rules so that nothing has to be rebuilt. No push code exists.

## 1. One message, one life

`QUEUED` → `SENDING` → `SENT` → `DELIVERED`, or `FAILED`, `UNKNOWN`, `EXPIRED`.

| Question | Answer |
|---|---|
| Created | By a business event, as a background job written in the same transaction ([ADR 0004](adr/0004-background-jobs.md)) |
| Not twice | Unique `dedupe_key`, such as `order-shipped:FES-100286:sms` |
| Retry | Only after a definite temporary failure: 3 tries with backoff. A timeout after sending is `UNKNOWN`; the provider is asked, the message is not resent |
| Too late | `expires_at`: an OTP after 2 minutes, a delivery notice after 24 hours. Expired messages are not sent |
| Consent | Order messages need none. Marketing needs `marketing_consent_at`, checked again **at sending time** |
| Edited | Staff edit templates; variables come from a fixed list. The OTP text cannot be edited |
| Seen | Delivery log in the admin with masked phone numbers |

OTP is sent directly, not through the queue: a late code is useless.

## 2. Push, when it is built (after 1.0)

Table `push_subscriptions` is drafted in [schema-future.sql](database/schema-future.sql). One row per browser or app installation; a customer may have many.

| Identifier | What it is | Rule |
|---|---|---|
| Installation id | Random id we create on first use, or the Firebase Installation ID in an app | Names the installation. **Cannot receive messages** |
| Web Push subscription | Endpoint + `p256dh` + `auth` keys from the browser | The address for a browser. Changes over time |
| FCM registration token | The address for a mobile app | **Not the same as the Firebase Installation ID.** Changes over time |

For the web, plain Web Push with VAPID keys is enough; Firebase is needed only for a mobile app. Its availability to our customers must be tested first.

| Moment | What happens |
|---|---|
| Permission | Asked after a clear action, such as "tell me when it is back", never on page load |
| Registered, and at every sign-in and app start | Insert or update by installation id; new endpoint, permission, `last_seen_at` |
| Token changed | Same row, new address. An address already on another row moves here: unique endpoint |
| Permission withdrawn | Row disabled at the next visit, or when the push service refuses |
| Sign out | `customer_id` removed **before** the session ends. If the browser is offline, the server still cuts it, because the row knows its session |
| Another person signs in on the same browser | The row moves to the new customer in one update |
| Session revoked or expired | The link to the customer is cut with it |
| Private content | Never in the payload. It says "your order has news"; details load after a session check. So a shared device shows nothing private |
| 404 or 410 from the push service | Disabled at once |
| Other errors | Counted; disabled after 10 in a row |
| Not seen for 180 days | Deleted by the cleanup job |
| Preferences | Per customer and topic: orders, back in stock, offers. Offers are off by default |

Push never replaces SMS for OTP or payment.

## 3. Tests required with push

Two browsers; shared browser with two customers; sign-out offline; rotated token; duplicate registration; 410; withdrawn permission; retry without a duplicate; no private text in a payload.
