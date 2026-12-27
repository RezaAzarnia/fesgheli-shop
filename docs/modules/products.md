# Module sheet: products, variants, prices, collections

Code: `apps/api/src/products/`. Decisions: D-28, D-29, D-31, D-38, D-39, [ADR 0010](../adr/0010-stock-kept-by-the-ledger.md) point 4.
Pictures and publishing are the next package: a product cannot be published before pictures exist, so no route here publishes one. Stock, search and the shop's own routes come later too.

## Life

| Question | Answer |
|---|---|
| Created | A product as a draft, by `catalog.write`, with a name and an address. Variants by choosing colours and sizes: every missing pair is made, with one price and an automatic SKU. This also needs `prices.write` |
| Read | By `catalog.read`. Buying prices only by `costs.read`: for others the field is not in the answer |
| Changed | Text, categories, attributes, SKU and barcode: `catalog.write`. Selling prices: `prices.write`. Buying prices: `costs.write` |
| Never changed | The number of a product; the colour and size of a variant. The address once the product has been published (redirects come with publishing). The size system once there are variants |
| Archived | By `catalog.publish`; comes back as a draft |
| Deleted | Never. A variant is switched off |
| Prices | Whole tomans, stored in rials, sent as text. Every change is written to `price_history` by a trigger, with person and reason; that table only grows |

## States

| Thing | Transitions | Forbidden |
|---|---|---|
| Product | draft → archived → draft | Anything else: 409 `INVALID_STATE`. An archived product cannot be edited |
| Collection | draft ⇄ published, both → archived → draft | The same |
| Collection kind | by hand or automatic, chosen when it is made | A hand-made one has no rules, an automatic one has no list of goods: 409 `INVALID_STATE` |

An automatic collection holds every product for which each given rule is true: gender (girls and boys include unisex), age, category with its children, brand, and one value of each given attribute group. Age is true when an active variant has a size whose age range overlaps.

## Trouble

| Case | Answer |
|---|---|
| Two people edit one product | The second gets 409 `VERSION_CONFLICT`. Variants and prices carry their own versions |
| Prices of 200 variants, one is stale | None is changed |
| The same colours and sizes are sent twice, or at the same moment | Each pair exists once; the second answer adds nothing |
| An automatic SKU is already taken by a hand-written one | It gets `-2`, `-3` … |
| Two people take the same SKU or barcode at once | One succeeds, the other gets 409 `DUPLICATE` with the field |
| A 13-digit barcode with a wrong check digit | Saved, with `barcodeSuspicious: true`: some suppliers print their own |
| Size of another system, or a system of another brand | 422; the first is also refused by the database |
| Buying price unknown | Empty, never zero |
| Server stops half-way | One transaction per request: all or nothing |

## Proof

Audit entries `product.*`, `variant.*`, `collection.*`. Buying prices are never written there, only that they changed; the figure is in the price history.
Tests: `apps/api/test/auth/products.test.ts`, `access.test.ts`.

| # | Accepted when |
|---|---|
| 1 | 2 colours × 3 sizes give 6 variants with SKUs such as `FES-113-CRM-0306`; a second request gives none |
| 2 | A-14: hand-written SKU, automatic SKU and barcode, doubled and in parallel |
| 3 | A-12: a buying price is in no answer, audit entry, error or log for a role without the right |
| 4 | Every price change is in the history once, with person and reason, whoever writes it; nobody can change the history |
| 5 | An automatic collection follows its rules when a product changes; unisex goods are in both |
| 6 | Every role on every route, as in the permission matrix |
