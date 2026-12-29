# Module sheet: pictures and publishing

Code: `apps/api/src/media/`, and publishing in `apps/api/src/products/`. Decisions: D-19, D-30, [ADR 0011](../adr/0011-product-images.md), [review of sizes](../PRODUCT_SIZE_REVIEW_FA.md).

## Life of a picture

| Question | Answer |
|---|---|
| Created | By `catalog.write`: the file itself is the body of `POST /admin/media`, JPEG, PNG or WebP, up to 10 MB and 40 megapixels, no side over 12,000. What it is, is read from its content |
| Processed | By the worker: decoded, turned, written anew as WebP, 320, 640, 1080 and 1600 wide and one master of at most 2400, never enlarged. The uploaded file stays for a day, because a backup made at that moment may still need it |
| Used | By a product, in an order, with a text for blind visitors and a colour if it shows one |
| Read | A ready file by anyone who knows its address, kept by browsers for a year. The address holds a random id, so pictures of drafts cannot be guessed, but they are not secret |
| Changed | Never: a new picture has a new id |
| Deleted | Once a day, when nothing has used it for 24 hours, counted from the moment it was let go. Its files go with the next cleaning, so every row in a backup still has its files |

The database keeps the id, not a place: the key is `products/<id>/<width>.webp`, the address is `MEDIA_BASE_URL` and the key. All access goes through `storage.ts` (`put`, `get`, `exists`, `delete`, and `list` for the daily cleaning).

## States

| Thing | Transitions | Forbidden |
|---|---|---|
| Picture | pending → ready, pending → failed | Back. A failed one says why: `NOT_AN_IMAGE`, `TOO_LARGE`, `NOT_PROCESSED` |
| Product | draft → published, published → draft, both → archived → draft | archived → published: 409 `INVALID_STATE` |

A product can be published with a main category, one ready picture, one active variant and a confirmed size. Otherwise 422 `INCOMPLETE` with everything that is missing; the product shows the same list in `missing` beforehand. No stock is no obstacle.
A published product cannot lose any of these: 409 `PUBLISHED_INCOMPLETE`. The date of the first publication stays for ever; a trigger refuses to change it.
When the address of a product that was once published changes, the old one is kept and leads to the new one, also after several changes: the shop asks `GET /redirects`. An old address cannot be taken by another product.

## Trouble

| Case | Answer |
|---|---|
| Not a picture, a disguised one, damaged header | 422 with the reason, nothing is stored |
| Damage that only decoding shows | `FAILED`, visible at the picture. Not tried again |
| Too large | 413. Over 40 megapixels: 422, before decoding |
| A slow connection | The upload has the 15 seconds of every request, so the panel makes photos smaller before sending. After that nothing is stored any more |
| Many at once | 6 at the same time, then 503 `BUSY` with `Retry-After`; 60 a minute from one address. Redis down: refused |
| The computer has no memory or is too slow | Tried again; the picture is not blamed |
| Worker stops half-way | The job runs again and writes the same files |
| Work done twice | The same keys; the state changes once |
| Upload stored, database failed | A file without a row, deleted after 24 hours |
| Place for files not set | 503 `MEDIA_UNAVAILABLE`. Production refuses the local folder until D-19 is decided |

## Proof

| # | Accepted when |
|---|---|
| 1 | A-03: SVG, HTML named jpg, a decompression bomb and a large file are refused and nothing is stored |
| 2 | The files hold no trace of the camera, its place or anything hidden behind the picture |
| 3 | A-10: incomplete publishing is refused with the list; a published product stays complete |
| 4 | A-17: a worker that stops and starts again leaves one set of files |
| 5 | A-18: another storage in a test, no change in products |
| 6 | The cleaning deletes only what nothing uses, in the order above |
| 7 | An old address leads to the present one after two changes, and never in a circle |

Tests: `apps/api/test/auth/media.test.ts`, `access.test.ts`.
