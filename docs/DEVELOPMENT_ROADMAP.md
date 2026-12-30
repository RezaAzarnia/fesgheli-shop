# Development roadmap

Each phase has its own branch and ends with a written report, test output and **your approval**. The next phase does not start before that.
No calendar dates are given: the biggest unknowns are provider contracts, legal texts and photography, which are outside the code.

## 1 and 2. Phases

Replaced on 2026-12-29 by order of the owner (small shop, KISS, YAGNI): **[LAUNCH_PLAN_FA.md](LAUNCH_PLAN_FA.md)**. It says what the launch needs, what comes later and what is not built. The older phase texts are in the history of this file.

| Phase | State |
|---|---|
| 1, 1.1 Backend base, jobs, CI | Verified in CI, merged into `master` with `237f3ec` |
| 2 Sign-in, permissions, security | Verified in CI, merged with `178ac20`: [report](PHASE_2_REPORT_FA.md). The merge accepts none of the open risks |
| 3 Goods and stock | Built and tested; waits for the owner's own trial and the merge: [report](PHASE_3_REPORT_FA.md) |
| 4 Buying, with a trial payment | Plan only: [PHASE_4_PLAN_FA.md](PHASE_4_PLAN_FA.md). Starts with the approval of the owner |
| 5, 6 | Each starts only with the approval of the owner |

In the tables below "Phase 5" and "Phase 6" of older decisions mean the running of the shop and the launch.

## 3. Decisions needed from you

| # | Decision | Recommendation | Blocks |
|---|---|---|---|
| D-01 | Stack and architecture | **Approved.** Release 1.0 scope confirmed: purchases, costs, expenses, profit and manual in-store sales included | |
| D-02 | Development install | **Done:** portable PostgreSQL and Garnet on drive D. Docker later | |
| D-20 | Background jobs | **Decided in Phase 1.1:** pg-boss on PostgreSQL ([ADR 0004](adr/0004-background-jobs.md)) | |
| D-21 | Remove `back/` (old map server, unused) | **Done on 2026-12-27.** The map key comes from `config\map.env` outside the repository. The map module itself stays in Phase 4 | |
| D-22 | Second place for backups outside this PC, who holds the key copies, RPO 15 min, RTO 4 h. Encryption is **done** ([ADR 0009](adr/0009-encrypted-backups.md)) | [Checklist](BACKUP_AND_DISASTER_RECOVERY.md), section 3 | Launch |
| D-23 | Legal retention of orders, payments and customer data | Ask your accountant and lawyer; nothing is deleted until then | Launch |
| D-24 | Protection of the SMS budget | **Done:** own puzzle, hourly budget ([ADR 0008](adr/0008-sms-abuse.md)). **Open, not accepted:** many addresses together can still use up the shop's budget, [THREAT_MODEL.md](THREAT_MODEL.md), section 5 | Real SMS |
| D-25 | Lockout of one chosen phone number for a day | **Open, not accepted:** [THREAT_MODEL.md](THREAT_MODEL.md), section 5 | Real SMS |
| D-26 | Independent review of the last P3 corrections of Phase 2 (`89c81b2`, `353ea97`) | **Reviewed on 2026-12-27:** no P0 or P1. Two P2 and several P3 repaired ([report](PHASE_2_REPORT_FA.md), section 10), merged with `d540b89`, CI run 19 green. **Open** until the owner accepts them | Real SMS, launch |
| D-03 | Brand spelling | **Fesgheli, pending final confirmation.** Kept in one setting | Launch |
| D-04 | Remove unused Parsimap code | **Done** after checking dependencies | |
| D-05 | People and their roles, second owner | Two owners. Eight roles as in [PERMISSION_MATRIX.md](PERMISSION_MATRIX.md); check what each may do | Phase 5, launch |
| D-06 | SMS provider | Choose by delivery rate and template approval | Real SMS |
| D-07 | Payment gateway(s) | One gateway at launch | Real payment |
| D-08 | Stock hold time | **Built with the proposed 15 minutes**; the owner may change it. Longer if the session of the real gateway is longer | |
| D-09 | Refunds with one manager | Second approval above a set amount | Phase 4 |
| D-10 | Shipping methods, prices, free limit | The owner sets them in the panel. None is made by us; until then the checkout is closed. No delivery slots | The first order |
| D-11 | Return rules (site now says 7 days) | Confirm with a lawyer | Phase 4, 6 |
| D-12 | Approve the admin pages of Phase 3 | **Decided on 2026-12-29:** design B (glass) with the main menu as a sidebar on the right: [ADMIN_DESIGN_CHOICE_FA.md](ADMIN_DESIGN_CHOICE_FA.md). Built in `apps/admin`: [sheet](modules/admin-panel.md) | Every panel page of Phase 3 |
| D-13 | Approve the homepage and shopping path prototypes | Approve or comment | Phase 6 |
| D-14 | Search metadata approach | Server-provided metadata first | Phase 6 |
| D-15 | Real product photos; replace 15 damaged ones | Start now, usually slow | Launch |
| D-16 | Phone, address, guild number, eNAMAD, invoice and tax duties | Confirm with your accountant | Launch |
| D-17 | Evidence for organic and anti-allergy claims | Remove until proven | Launch |
| D-18 | Remove invented reviews and ratings | Remove | Launch |
| D-19 | Hosting, storage, CDN; production server, domain, TLS and `TRUSTED_PROXIES` | Decide after D-06 and D-07 | Launch |
| D-27 | Suppliers, purchases and expenses | **Decided:** Phase 5. Until then buying prices are entered by hand, behind their own right | |
| D-28 | Sizes | **Decided:** age, number, text, height, free, own sizes of a brand, guides, order. The numbers 30 to 50 stay as a system. Sizes of the 35 products are confirmed from the garment before publishing: [review](PRODUCT_SIZE_REVIEW_FA.md) | |
| D-29 | Who sees buying prices | **Decided:** only holders of the financial right; not the warehouse | |
| D-30 | Where photos stay until D-19 | **Decided:** drive D, behind an interface that allows an object store later | |
| D-31 | Product code (SKU) | **Decided:** made by the system; own codes and barcodes allowed; never twice | |
| D-32 | Category and collection | **Decided:** two separate things. A product may be in several collections | |
| D-33 | ADRs [0010](adr/0010-stock-kept-by-the-ledger.md) to [0013](adr/0013-persian-search.md) | **Accepted:** approved on condition of an independent review; reviewed on 2026-12-27: no P0, two P1 and 23 P2, worked into the ADRs and the schema draft | |
| D-34 | Complete paths instead of layers | **Decided:** yes | |
| D-35 | Brands | **Decided:** optional | |
| D-36 | Stocktaking | **Decided:** in the panel and with Excel; every change traceable | |
| D-37 | BullMQ: a library that the app does not use | **Done on 2026-12-27:** library and its probe removed. The probe of plain Redis commands stays and now fails CI on real Redis ([ADR 0003](adr/0003-garnet-in-development.md)) | |
| D-38 | Tree of categories | **Decided:** by kind of garment, sleepwear included; girls, boys and unisex are an attribute; collections fill themselves from any attributes; nothing about categories in source code; today's addresses are kept as far as possible | |
| D-39 | A new right `costs.write` to enter buying prices | **Decided:** owner and holders of the financial right, enforced by the server | |
| D-40 | Second look at changes in the panel | **Decided on 2026-12-30:** an ordinary change of price or stock needs no second code; the right to do it and its history are required. Applying an Excel file needs a proof of identity of the last ten minutes, on the server. Publishing or taking back several products at once is asked about in the panel first; each product is still a decision of its own on the server | |
| D-41 | Contact form, newsletter | **Decided on 2026-12-30:** hidden until messages really arrive somewhere. The newsletter is hidden for the same reason | |
| D-42 | Sample goods and "ready to ship" | **Decided on 2026-12-30:** the samples stay drafts; the shop says "in stock" and promises no time | |
| D-43 | Coupons and messages about orders | **Decided on 2026-12-30:** Phase 5. The sign-in of customers stays as built in Phase 2. A real payment gateway needs refunds first, so it opens after Phase 5 at the earliest | Real payment |
| D-44 | Fixed pictures of the storefront | **Decided on 2026-12-30:** replaced by neutral ones without foreign text; the owner's own come later. The panel cannot change them today: a place for the picture of a category is proposed for Phase 4 | |
| D-45 | Sign-in to the panel | **Decided on 2026-12-30:** e-mail and password. The second factor is a choice of each person ([ADR 0016](adr/0016-second-factor-by-choice.md)) | |

### Release gates

Ordered by the owner on 2026-12-27. Merged code is not a released product: each line stays closed until every decision in it is solved, or accepted by the owner in writing here.

| Gate | Closed until | Held by |
|---|---|---|
| Sending real SMS | D-06, D-24, D-25, D-26 | No real provider exists in the code: `SMS_PROVIDER` knows only `none` and `sandbox`, and production refuses `sandbox` |
| Production | The gate above, D-05, D-19, D-22, D-23, and every other decision above that blocks the launch | No server exists. Secrets, HTTPS origins and proxies are checked at the start of the API |

## 4. Main project risks

| Risk | Response |
|---|---|
| Gateway or SMS contract is late | Adapters; sandbox work continues |
| New major versions are not compatible with each other | Spike first, pin the previous major |
| Photos and texts are late | Started now, tracked as launch blockers |
| Scope growth | [LAUNCH_PLAN_FA.md](LAUNCH_PLAN_FA.md), section 1 |
| Prisma cannot express some rules | Raw SQL migrations, already in the draft |
