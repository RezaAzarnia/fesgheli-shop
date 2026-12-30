# Module sheet: texts of the shop

The sentences about the shop itself: the announcement bar, the opening of the home page, its benefits, the services in the footer, the line under the buy button, the shop's description, its telephone, e-mail and Instagram.
They were invented in the design. Now each one is shown only when somebody with the right has recorded it. Code: `apps/api/src/settings/`. Table: `store_settings`, key `shop.texts` (it exists since phase 1, no migration).

## Life

| Question | Answer |
|---|---|
| Created | At the first save. No migration, default or starter data writes a sentence: an invented claim must not become a recorded one |
| Read | By anybody, `GET /shop-texts`, without version and editor. In the panel `GET /admin/shop-texts`, with `settings.write` |
| Changed | `PUT /admin/shop-texts`, whole, with the version that was being looked at. Owner only at first; it is a sensitive right and needs a fresh proof of identity |
| Emptied | An empty box. The place of the text then disappears from the shop |
| Deleted | Never: the application has no DELETE right |
| Expires | Not applicable. A browser may keep the public answer for 60 seconds |

## Rules and trouble

| Case | Answer |
|---|---|
| Nothing recorded | 200 with empty texts, version 0. The shop shows its neutral words and hides the rest |
| Too long, too many, unknown field, unknown icon, half a benefit | 422 with the field |
| Two people save, also at the very first save | One wins, the other gets 409 `VERSION_CONFLICT`; nothing is overwritten |
| HTML in a text | Shown as letters. The storefront puts it in as text, never as HTML |
| Network drops, server stops half-way | Change and audit entry `settings.shop_texts.update` are one transaction |
| The storefront gets no answer | It hides these places, as if nothing was recorded. Goods stay visible |

A wrong claim is the responsibility of the person who records it; the audit trail names them.

## Accepted when

| # | Case | Proof |
|---|---|---|
| 1 | A new shop answers with nothing invented | `test/auth/shop-texts.test.ts` |
| 2 | Saved texts reach everybody, the version and the person do not | same |
| 3 | Of two saves at one moment exactly one wins, at the first save too | same |
| 4 | Wrong input changes nothing | same |
| 5 | Every other role is refused | `access.test.ts` |
| 6 | On the pages: empty shows no claim, recorded shows the text | `front/e2e/routes.cjs`, `front/e2e/texts.cjs` |
