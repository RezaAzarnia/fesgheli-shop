# Module sheet: the storefront reads the real server

Code: `front/src/lib/api.ts` (questions and answers), `front/src/lib/catalog.ts` (addresses, filters, cards), the pages Home, Shop, Search, Categories, Product and Wishlist.
Routes it reads: [shop-catalogue.md](shop-catalogue.md). The look is the approved one and stays (D-38, scope decision of 2026-12-29).

## What comes from where

| Thing | Source |
|---|---|
| Goods, names, prices, former prices, stock, pictures, colours, sizes, descriptions, specifications, size guide, related goods | The server, at every visit. The browser may keep an answer for 60 seconds |
| Categories: names, order, number of goods | The server. The storefront only knows a picture for some addresses; an unknown one gets a general picture |
| `/category/girls`, `/category/boys`, `/category/newborn` | Not categories (D-38): the same page with the filter gender, or age 0 to 12 months. Their addresses are in the approved menu |
| Filters | What the server says exists, with its counts. A ticked choice stays visible when it gives nothing |
| Cart, checkout, orders, account | **Still a demonstration** in the browser, until phase 4. A line of the cart keeps the variant and a copy of name, picture and price only to show them; no order leaves the browser |
| Star ratings and customer reviews | **Still invented**, only for the goods of the sample, in `data/demoRatings.ts` and `data/productContent.ts`. The owner decides whether they go. Other goods show none. **Blocks production**: the real goods get the addresses of the sample, so they would show invented stars and «verified buyers» |
| «Most popular», «best selling» | The server knows neither. They show the newest until the owner decides |

## States of a page

| State | What the customer sees |
|---|---|
| Waiting | Quiet boxes in the places of the cards; the old list stays while a filter changes |
| Answer | The page |
| Nothing is published yet | «Back soon with new goods», no filter to clear |
| Nothing fits | The approved texts for an empty list or an empty search |
| 404 for a product | The new address if there is one (`/redirects`), otherwise the not-found page |
| No answer within 10 seconds, 429, 5xx, no JSON | Header and footer stay, a message with «try again». **Never** the not-found page and never an empty shop |

## Rules

| Rule | Kept by |
|---|---|
| Prices are rials as text on the way and toman on the screen; nothing is rounded up or down in silence: a price that is no whole toman is shown with its fraction | `toman()` |
| Only pairs of colour and size that the server gives can be chosen; a sold-out one cannot go into the cart; the price is that of the chosen pair | `ProductPage` |
| A quick purchase takes the first pair that can be bought, asked for at that moment | `ShopProvider` |
| A price limit is only sent when the customer moved the slider, so dearer goods never vanish by themselves | `queryOf()` |
| An answer that comes too late for an older question is dropped | `useApi()` |
| The category of a page is itself a ticked choice. Another tick adds its goods, as in the approved sidebar; «clear all» leaves the category of the page | `ShopPage` |
| No secret and no personal value is in an address or a message | there is none to send: only public routes |

## Accepted when

| # | Criterion | Test |
|---|---|---|
| 1 | The browser tests from before pass against the real server and the 35 sample goods | `front/e2e/{smoke,routes,flows}.cjs` |
| 2 | Server away: message and «try again» on home, shop, search and product, and the page recovers | `flows.cjs`, suite `server-away` |
| 3 | What the page shows is what the server says: price, number of goods, sold-out pair | `flows.cjs`, suite `real-data` |

All of it: `node front/e2e/with-api.mjs`. It needs an **empty** test database and refuses any other one.

## Open

| # | Item | Until |
|---|---|---|
| 1 | «Without demonstration data» is not reached while ratings, reviews, «most popular» and «best selling» are there | the owner's answer, and before any real product is published |
| 2 | Goods without a size guide show one general table that nobody measured on these garments | real size guides, before the launch |
| 3 | The sizes 30 to 50 are offered always (D-28), and none of the 35 sample goods has them | the sizes are read from the garments |
| 4 | The browser tests allow 10,000 requests a minute, development 1,200; the default is 120 for one address. A shop page asks 3 or 4 times (list, counts, categories), home 3, a product 2, the wishlist once for each product, all without the pictures. Many phones can share one address | looked at with the real server |
| 5 | A first visit shows a sample cart and wishlist | phase 4 |
