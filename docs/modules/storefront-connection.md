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
| Cart, addresses, ways of sending, orders, payment, invoice, account | The server ([orders.md](orders.md)); `front/src/lib/server.ts`. The browser keeps ids, never an amount that is charged |
| Wishlist | This browser only |
| Star ratings and customer reviews | None. The server knows none, so none are shown; the tab of the reviews says that there are none yet |
| What the shop says about itself: announcement, benefits, services, delivery line, telephone, e-mail, Instagram | [shop-texts.md](shop-texts.md). Nothing recorded: the place is hidden, or a neutral sentence stands there |
| Links to a fixed category (banners, tab «sleepwear» of the home page) | Shown only while the category is visible and has goods |
| «Most popular», «best selling» | Not offered. An old address with them shows the newest. They come back with real sales |
| Size guide | Only the one recorded for the product or its size system. Otherwise neither link nor hint |
| Care of the garment | Lines of the specifications whose name speaks of washing, drying, ironing or care |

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
| A quick purchase adds goods with a single variant. Goods with several lead to their page: the customer chooses colour and size, never the shop. «View details» stands on a button that leads there | `ShopProvider`, `WishlistPage` |
| All visible main categories with goods are on the home page, in the order of the panel | `HomePage`, `useCategories()` |
| A price limit is only sent when the customer moved the slider, so dearer goods never vanish by themselves | `queryOf()` |
| An answer that comes too late for an older question is dropped | `useApi()` |
| The category of a page is itself a ticked choice. Another tick adds its goods, as in the approved sidebar; «clear all» leaves the category of the page | `ShopPage` |
| No secret and no personal value is in an address, a message or the storage of the browser. Exception: the number a code was sent to, until the tab closes | `AccountProvider`, `lib/checkout.ts` |
| The page never says that something is paid before the server says so; coming back from the gateway only makes it ask | `PaymentResultPage`, `useOrder()` |
| An order that got no answer is sent again with the same key, also after a reload | `orderKey()` |
| While the result of a payment is unknown, no second payment is offered | `PaymentResultPage` |
| A test payment is called a test on every page that names it, also on the invoice | `gatewayName()`, `payment.test` |
| After the sign-in only a page of this shop is opened | `inside()` |
| No field for a discount code, no day or hour of delivery, no promise of free sending: nobody keeps them yet (coupons: phase 5) | `flows.cjs`, `routes.cjs` |

## Accepted when

| # | Criterion | Test |
|---|---|---|
| 1 | The browser tests from before pass against the real server and the 35 sample goods | `front/e2e/{smoke,routes,flows}.cjs` |
| 2 | Server away: message and «try again» on home, shop, search and product, and the page recovers | `flows.cjs`, suite `server-away` |
| 3 | What the page shows is what the server says: price, number of goods, sold-out pair | `flows.cjs`, suite `real-data` |
| 4 | No invented claim, star, review, sort, size guide or full cart on any page | `routes.cjs` (every address, three widths), `flows.cjs`, suites `product` and `first-visit` |
| 5 | Recorded texts are shown, as text | `texts.cjs` |
| 6 | From the cart of a guest to the paid order and its invoice, with a failed payment on the way, by hand and with one order at the end | `flows.cjs`, suite `checkout` |
| 7 | Changed price, lost answer, silent gateway: nothing is ordered twice, charged differently or called paid | `flows.cjs`, suite `checkout-when-things-change` |
| 8 | Orders, addresses, names, sign-in with a wrong and a right code, sign-out | `flows.cjs`, suites `account`, `sign-in-page` |

All of it: `node front/e2e/with-api.mjs`. It needs an **empty** test database and refuses any other one.

## Open

| # | Item | Until |
|---|---|---|
| 1 | Names and descriptions of the 35 sample goods claim things nobody has proved (organic, hypoallergenic). They are drafts; the owner corrects each before publishing it | first publication |
| 2 | WebKit on Windows refuses `Secure` cookies on http, so cart and sign-in can only be tried there with https. Chrome and Firefox accept them on 127.0.0.1 | a test address with https (phase 7) |
| 3 | The sizes 30 to 50 are offered always (D-28), and none of the 35 sample goods has them | the sizes are read from the garments |
| 4 | The limit of requests, measured on the real server | the server is set up |
| 5 | Safari on a real iPhone has not been tried | before the launch |

## Limit of requests for one address, measured on 2026-12-30

Built storefront, real API with the defaults, pictures not counted. A page asks 1 to 4 times.

| Case | Result |
|---|---|
| One quick customer, 24 pages in 31 seconds | 84 requests, none refused, and none at this pace for as long as they like |
| 12 customers behind one address, 4 pages each within a few seconds | 144 requests, 24 of them asked to wait up to 10 seconds. The shop waits and asks again by itself, once |

Reading the goods has its own budget of 120 in 10 seconds; why that number, and why not 1200 a minute: [SECURITY_ARCHITECTURE.md](../SECURITY_ARCHITECTURE.md), section 8. Sign-in, SMS, the panel and everything else keep their low limits (`security/limits.test.ts`). The address itself is believed only from `TRUSTED_PROXIES` (`security/proxy.test.ts`).

## Browsers, on 2026-12-29

| Browser | Suites `routes` (1440, 390 and 360 px) and `flows` |
|---|---|
| Chrome | passed, also in CI |
| Edge 159 | passed |
| Firefox (Playwright build 1465) | passed |
| WebKit 18, the engine of Safari, on Windows | passed against the built storefront. The message «access control checks» is explained below |

**«Fetch API cannot load … due to access control checks» in WebKit.** It writes this for every question that begins in the moment its page is being left, also for its own address, where access control has no say. Proven on 2026-12-30 with a page of three lines that asks on `pagehide`: 6 of 6 times in WebKit, never in Chrome; a question that is already on its way gives nothing. In the shop it hits whichever question begins just then (seen for the shop texts and for a list). The page is gone, the storefront catches the failure, no customer sees anything: no change of the shop. The browser tests name it as a note and accept it only in WebKit and only for the shop's own address.

Two steps of `flows` failed now and then in WebKit (4 of 18 runs), both because a program is quicker than a hand: it pressed the heart while the folding menu still moved the page by 48 px, and it read the basket before the page after the payment was there. Both wait for the page now.

Once more: `BROWSER=firefox` or `webkit` with `PLAYWRIGHT_BROWSERS_PATH`, or `CHROME_PATH` for Edge. Before that `npx playwright-core install firefox webkit`. WebKit wants the built storefront: from the development server, which gives 65 files a page, it is too slow beside other browsers.
