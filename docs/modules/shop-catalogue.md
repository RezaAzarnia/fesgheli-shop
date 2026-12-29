# Module sheet: the catalogue the shop shows, and the search

Code: `apps/api/src/shop/` (public routes), `apps/api/src/search/` (search text). Decisions: [ADR 0013](../adr/0013-persian-search.md), [ADR 0014](../adr/0014-counts-from-memory.md), D-39.
The storefront reads it: [storefront-connection.md](storefront-connection.md).

## Life

| Question | Answer |
|---|---|
| What it owns | Nothing but three columns of `products`: `search_extra` (other words, by `catalog.write`), `search_name` and `search_text`. The last two are made by `search-text.ts` and by nothing else |
| Written again | In the same transaction as the change of a product, its variants or an imported file, and as the rename of a brand, category, colour or attribute. A moved category counts too, because the name of the parent is searched |
| All at once | `npm run renew-search`: for goods from before this module and after a change of `fold.ts`. The worker does it at every start, so no release can forget it. A second run changes nothing |
| Read | By anybody, without signing in. Only `GET` |
| Counts of the filters | From a picture of the published goods in memory, at most 30 seconds old: [ADR 0014](../adr/0014-counts-from-memory.md). Goods, prices and stock are always read afresh |
| Kept by the browser | 60 seconds, with an ETag. A refusal is never kept. The price that counts is the one the server finds at checkout |

## Routes

| Route | Answer |
|---|---|
| `GET /products` | Cards, at most 48 a page, and the total. `facets=true` adds what each choice would give |
| `GET /products/{slug}` | The product with its variants for sale, pictures, sizes and size guide |
| `GET /products/{slug}/related` | Up to 8 with the same main category for the same children, those in stock first |
| `GET /categories` | The visible tree with the number of published goods |
| `GET /collections`, `/collections/{slug}` | The published ones whose time it is. Their goods: `GET /products?collection=` |
| `GET /redirects?path=` | The new address of a renamed product |

## Rules

| Rule | Kept by |
|---|---|
| Never in an answer: buying price, exact stock, SKU, barcode, internal number, version, drafts, archived goods | Each query names its columns; a test reads whole answers |
| Stock is only `IN_STOCK`, `LOW` or `OUT`, by the same formula as in the panel | `STATE` in `inventory/ledger.ts` |
| Age, size, colour, price, stock and discount must be true for **one and the same** variant | `filters.ts` |
| The price of a card is the lowest among the variants that fit; the former price is of that same variant | `shop.service.ts` |
| Several values of one filter: one of them. Several filters, or attributes of two groups: all of them | `filters.ts` |
| Girls and boys include unisex. An age fits when the ranges overlap | as in automatic collections |
| A count takes the other filters as they are and leaves its own kind out | `facets.ts` |
| «Greatest discount» goes by the price that the card shows | `shop.service.ts` |
| Values go to the database only as parameters; sorting comes from a fixed list | DTO and `Prisma.sql` |

## Trouble

| Case | Answer |
|---|---|
| Unknown filter, sort or shape; more than 80 letters; more than 20 values | 422 with the field |
| A category, brand or collection that does not exist, is hidden or not open yet | An empty list: it does not tell which |
| A SKU or barcode in the question | Found only as a whole and only for goods for sale. Staff find any part of it |
| The name of a hidden category | Finds nothing |
| «3-6 ماه» for a size «۳ تا ۶ ماه» | Not found: ages are a filter |
| The counts cannot be renewed | The list comes with `facets: null` |
| A rush on the public pages | 503 for some of them; sign-in and staff have their own connections |
| A code with two signs in a row, such as `AB--12` | Customers do not find it; automatic codes have none |
| A release over data from before 2026-12-28 | Run `renew-search` after the old processes have stopped and before the shop opens: old texts still hold codes |
| A question of signs only | As if nothing was asked |
| More than six words | The first six count |
| Draft, archived or unknown product | The same 404 |
| An old address whose product is no longer shown | 404 |
| A rename while a product with that name is being saved | One waits for the other, in a fixed order; afterwards both texts are right |
| A category below a hidden one | Unknown to the shop. Its goods stay visible, without the path |
| Redis is down | Browsing goes on; only the general limit per address is missing |

## Accepted when

| # | Criterion | Test |
|---|---|---|
| 1 | A-07: 5,000 products, 8 customers at once without a pause: 95 % of the mixed answers under 200 ms, and of each kind under 400 ms | `speed/catalogue.test.ts`, a run of its own |
| 2 | A-08: letters, digits, marks and half-spaces make no difference | `auth/shop.test.ts`, `unit/persian.test.ts` |
| 3 | A-09: colour and size that are not in one variant show nothing | `auth/shop.test.ts` |
| 4 | List, order, pages and every count agree with a plain calculation, for random goods and random questions | same |
| 5 | Nothing internal is in an answer; drafts are nowhere | same |
| 6 | Renames during saves leave no old text | same |
| 7 | Exactly these routes are public | `auth/access.test.ts` |
| 8 | Memory of the counts: cold, warm, a hundred at once, renewal, failure, database gone, publication and withdrawal, two processes, a rush | `auth/shop-counts.test.ts` |
| 9 | One count takes less than 20 ms for 5,000 goods and 200 ms for 50,000, in a memory of fixed size | `speed/counts.test.ts`, with the machine to itself: among the other tests it failed once in CI (run 42, 21.1 ms) though the code was that of runs 34 to 41 (4 to 10 ms) |

**Measured** on 2026-12-27 on the development PC, 3,520 mixed answers through HTTP, program and database on the same machine: half in 63 ms, 95 % in 182 ms, the slowest 272 ms. The dearest kind, many filters with all counts and never the same question twice, 216 ms for 95 %.

**Then on the CI machine**, four cores for database, API and customers together:

| Run | What was new | Half | 95 % | Result |
|---|---|---|---|---|
| 32 | First version | | | Stopped at the time limit: the database image compiles dear questions anew each time (JIT), the one for Windows does not |
| 33 | JIT off, each condition worked out once, a list chooses its page before it reads prices | 131 ms | 963 ms | Too slow: the counts alone needed about a second |
| 34 | Counts from memory, `17d65e5` | 76 ms | 134 ms | Reached; 99 % in 163 ms, the slowest 234 ms, 7.3 questions to the database for each answer |
| 35 | Review findings; a slower machine of GitHub | 136 ms | 251 ms | **failed** |
| 36 | Less work for a price limit, related goods and categories | 78 ms | 131 ms | Reached; 99 % in 166 ms. Three quarters of what was left was the list itself |

**Why run 35 failed.** The machine, not the change: questions whose code was the same slowed down as much (one product 45 to 73 ms, categories 75 to 139 ms) and the ordinary tests took 1.4 times as long. Old and new code measured in turn on one PC: 109 and 289 ms with other work going on, then 70 and 64 ms when it was quiet. So the limit stayed and the database got less to do, for the same answers: a price limit alone no longer joins sizes, colours and stock (16 to 8 ms), related goods stop at the eighth (10 to 1 ms), the categories sort half as much (13 to 6 ms). After run 36 the list keeps only the best page instead of sorting all hits, and finds the goods with a variant for sale in an index of its own (12 to 6 ms, a search 9 to 5 ms).
