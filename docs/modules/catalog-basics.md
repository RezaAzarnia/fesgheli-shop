# Module sheet: base lists of the catalogue

Categories, brands, colours, size systems with their sizes, size guides, attributes (fabric, season, occasion).
Code: `apps/api/src/catalog/`. Decisions: D-28, D-38. Products, collections and every public route come later: a list without products has nothing to show.

## Life

| Question | Answer |
|---|---|
| Created | By staff with `catalog.write`. Once, for an empty shop, by the server command `starter-cli` |
| Read | By staff with `catalog.read`. No public route in this package |
| Changed | By staff with `catalog.write`, with the `version` they were looking at |
| Never changed | Slug of a category or brand, code of a colour, size or attribute, kind and brand of a size system. Links, SKUs and Excel files point at them. The database gives no right to change these columns. A slug can change once old addresses are redirected (package 4) |
| Hidden | `isActive` or `isVisible` = false: not offered for new products; what already uses it stays correct |
| Deleted | Never. The application has no DELETE right |
| Expires | Not applicable: these are permanent lists |
| Gender | Not a category and not an attribute here: a column of the product (package 3) |

## States

| Thing | States | Rules |
|---|---|---|
| Any entry | active ⇄ hidden | Both ways, by `catalog.write` |
| Category | top level ⇄ below a top-level one | Two levels at most. A category with children cannot move below another. No circle. Forbidden: 409 `CATEGORY_LEVELS` |
| Size | belongs to one system for ever | Any kind may also carry an age range and a height range, both ends or neither |

## Trouble

| Case | Answer |
|---|---|
| Wrong input | 422 with the field. Unknown fields are refused |
| Arabic ي and ك, tatweel, doubled spaces | Made Persian and tidy before saving, invisible characters removed. The database refuses the common cases too, for whoever writes past the API |
| Name, slug or code in use | 409 `DUPLICATE` with the field. A repeated "create" therefore makes nothing twice |
| Two people edit one entry | The second gets 409 `VERSION_CONFLICT`; nothing is overwritten |
| Two moves that together would make three levels | One at a time by an advisory lock; the trigger checks again |
| New order while someone adds an entry | The request must name exactly the entries of the list; otherwise 409 `VERSION_CONFLICT` |
| Unknown parent, brand or guide | 422 `UNKNOWN` |
| Two people order one list | The later order stands, whole; the audit trail holds both |
| More than 500 entries that are ordered together | 409 `LIST_FULL`, also for a move: the panel shows these lists whole |
| Network drops, server stops half-way | Change and audit entry are one transaction: both or none |
| Database down | 503, like everywhere |

## Proof

Every write leaves an audit entry `catalog.<list>.<create, update or order>` with before and after. The owner and auditor read them. Like every audit entry it passes the redaction: an address of exactly 43 characters looks like a token and is hidden there.
Tests: `apps/api/test/auth/catalog.test.ts` (routes, parallel requests, database rules, starter data), `access.test.ts` (every role on every route), `test/unit/persian.test.ts`.

| # | Accepted when |
|---|---|
| 1 | Every list can be created, read, changed, hidden and ordered through the API, without a name or address of a category in the code |
| 2 | Age, number, text, height, free and brand-only size systems can be made |
| 3 | 20 parallel "create" requests with one slug make one entry |
| 4 | Parallel moves never make a third level |
| 5 | A role without `catalog.write` changes nothing; without `catalog.read` it sees nothing |
| 6 | Starter data can run twice without doubling or overwriting anything |
