# 0014: The counts of the shop's filters come from memory
Approved by the owner on 2026-12-28, with the goal of 200 ms for 95 % of the answers unchanged.

**Context.** Beside a list, the shop shows how many goods each filter would give. For 5,000 products PostgreSQL needed 100 ms of one core for that, each time. On the four cores of the CI machine 95 % of the answers came within 963 ms instead of 200, and a stranger could occupy all connections by asking for ever new price limits.
**Decision.**
1. Each API process keeps a compact picture of the **published** goods with a variant for sale: numbers in arrays, about 150 bytes a product. It holds only what a filter asks for. No draft, code, buying price or exact stock is in it.
2. **Age.** It is never used after 30 seconds, counted from before the question. From 15 seconds on, the first request starts a new one while the old one still answers.
3. **One at a time.** However many customers ask, one question fills it. After a failure nobody asks again for 3 seconds, and twice as long after each further one, up to 5 minutes. The counts are worked out only after the list was read: a refused request costs none.
4. **Only counts come from it.** The list, its total, prices, availability, the product page, and later cart, reservation, order and payment always ask the database.
5. **Changes.** A new, changed or withdrawn product, a hidden category or a sale shows in the list at once and in the counts of every process within 30 seconds. A browser may keep an answer for a minute more; an answer without counts is not kept. There is no message between processes: time alone is one rule for all, and nothing can be forgotten or lost.
6. **Trouble.** When it cannot be renewed, the old one serves to its 30th second; then `facets` is null and the list goes on. Without a database the answer is 503, never old goods.
7. **Memory is not the protection.** The public pages have a small pool of their own (`SHOP_DB_POOL_MAX`, 6). A rush there, also while Redis is down and no limit per address works, leaves the connections of sign-in, staff and later the checkout alone. Who finds none free within 3 seconds gets 503. The limit of 120 requests a minute for each address stays.
8. **Growth.** Linear and bounded: above 50,000 products the counts are left out and the log says why.

**Reviewed** independently on 2026-12-29 (commit `17d65e5`): no P0 or P1, two P2 and nine P3. Repaired: the picture is taken last, no counts for refused requests, the pauses, `no-store`, one deadline for repeated changes, the start pattern of the speed test. Accepted for a shop of this size: no limit on the number of waiting requests besides the one per address; 200 ms for a count with ten ages at 50,000 products.

**Other ways.** Redis for the counts: each question differs, so little would be shared. Counting in the background into a table: more to keep right, and still a question for each request. More processor: hides the open door for strangers.
**Cost.** The rules of the filters exist twice, in SQL for the list and in the program for the counts. A test compares both with a third calculation, for random goods and questions. Two pools: up to 16 connections and 2 for jobs in each process, to be counted against `max_connections`.
