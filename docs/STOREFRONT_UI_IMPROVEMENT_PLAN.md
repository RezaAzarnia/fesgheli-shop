# Storefront UI improvement plan

Improve, do not redesign. Prototypes: `prototypes/storefront-home/index.html` and `prototypes/storefront-shop/index.html`. Current state: `docs/evidence/storefront-before/`.
Work happens in Phase 6, after the prototype is approved. Finding IDs refer to [PROJECT_AUDIT.md](archive/PROJECT_AUDIT.md).

## 1. Fixed: what will not change

Brand name and logo, the three themes and their switcher, Vazirmatn, all current routes, overall page layouts, the account area structure, and the order of information in checkout.

## 2. Homepage

Measured at 390 px wide:

| | Today | Prototype |
|---|---|---|
| Page height | 7,782 px | 4,486 px |
| First product with a price | about 1,991 px | 791 px |

The prototype has fewer sections, so part of the difference is removed content, listed here for your decision:

| Change | Reason |
|---|---|
| Shorter hero | Products appear sooner |
| Age picker styled as a tailor's tape, filtering products in place | Age is the first question a parent asks |
| Eight categories, damaged photos replaced | 15 photos have interface screenshots baked in |
| Three trust sections merged into one | They repeated each other |
| Customer photo section removed | 3 of its 5 photos are damaged. It returns with real photos and written consent |
| "Anti-allergy certificate" removed | No evidence in the project |
| Policy links lead to real pages | Today they all lead to the contact page |

## 3. Shared components

| Component | Changes |
|---|---|
| Header | F-01 is fixed; search suggestions from the API; cart count announced to screen readers |
| Product card | Size is chosen before adding (F-09); colour swatches; size range; discount percentage calculated, not typed (F-12); sold-out state; 44 px touch targets |
| Images | AVIF/WebP, `srcset`, fixed aspect ratio, lazy below the fold |
| Colour and size selectors | Unavailable combinations are visible but disabled, with the reason |
| Errors | An error boundary (F-06), and a retry on every failed request |
| Text | 12 px minimum |

## 4. Page by page

| Page | Changes | Priority |
|---|---|---|
| Shop, category, search | Filters in the URL, server results with counts, applied-filter chips, helpful empty state | High |
| Product | Stock per size, size guide in a drawer, delivery and return summary near the button, sticky buy bar on mobile, real reviews only | High |
| Cart | Changes in price or stock explained per line; saved server-side | High |
| Checkout: address | All provinces and cities (F-07), saved addresses first, map optional, a missing `<h1>` added | High |
| Checkout: payment | Real methods only, final price from the server, clear "price changed" message | High |
| Payment result | Four states from the server: paid, failed, being checked, expired | High |
| Login, OTP | Real countdown from the server, paste support, SMS autofill where supported | High |
| Orders, order detail | Real timeline, tracking code, cancel, return request | High |
| Invoice | Seller data from settings; the word "official" removed until legally confirmed | High |
| Wishlist | Synced when signed in, back-in-stock state | Medium |
| Account, profile, addresses | API states, change phone with OTP, sign out of all devices | Medium |
| About, contact | Real details, working form | Medium |
| 404 | Keep | Low |

### Shopping path prototype

`prototypes/storefront-shop/` shows shop, product, cart, checkout and account in all three themes. What it proposes:

| Today | Proposed |
|---|---|
| Sign-in, address and payment on separate pages | One checkout page: phone code, address, shipping, then the gateway. Finished steps fold and stay editable |
| Quick add picks the first size silently | The card asks for the size |
| Filters in a side column, and a drawer on phones | Same layout; options show counts and the phone button shows how many items will appear |
| Size as a bare label | Size with height range, stock state and guide |
| Cart needs a return to the product to change size | Size and quantity change inside the cart |

This merges pages, so the old addresses redirect and the change needs your approval before any code.

## 5. New pages

`/faq`, `/size-guide`, `/shipping-policy`, `/returns-policy`, `/terms`, `/privacy`. All are CMS pages on one template with a table of contents and a last-updated date.
**The texts need the owner, and the legal ones a lawyer.** Drafts will be clearly marked as drafts and cannot be published by accident.

## 6. Performance and quality targets

Proposed; measured in Phase 6 on a mid-range phone profile.

| Metric | Today | Target |
|---|---|---|
| Homepage images | about 3.5 MB | under 700 KB on first load of a phone |
| Largest Contentful Paint | not measured | under 2.5 s |
| Layout shift | not measured | under 0.1 |
| Accessibility | sampled | WCAG 2.2 AA, no serious axe issue |
| Page titles and descriptions | one for the whole site | unique per page, with JSON-LD for products |

## 7. Method

1. One page group per pull request, API integration and visual change in separate commits.
2. Each includes before and after screenshots at 1440 and 390 px, in all three themes.
3. The existing route and flow tests stay green. Where behaviour changes on purpose, the test change is explained.
4. New photography is needed before launch. Better layout cannot fix wrong photos.
