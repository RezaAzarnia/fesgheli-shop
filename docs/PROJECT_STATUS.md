# PROJECT_STATUS.md — آخرین وضعیت واقعی پروژه فروشگاه فسقلی

آخرین به‌روزرسانی: **۲۰۲۶-۱۲-۳۱ (۱۰ دی ۱۴۰۵)**

## ۱. محیط واقعی فعلی
- **مسیر واقعی مخزن:** `D:\fesgheli-shop\fesgheli-shop` (`D:\FESGHELI\fesgheli-shop` روی این رایانه وجود ندارد)
- **محیط اجرایی محلی:** `D:\fesgheli-dev` روی این رایانه وجود ندارد (PostgreSQL و Garnet محلی نصب نیستند)
- **فضای دیسک:** درایو `C:` دارای **75.87 GB** آزاد، درایو `D:` دارای **141.95 GB** آزاد (بحران فضای درایو C مربوط به ماشین قبلی بود)
- **ابزارهای موجود:** Node `v26.7.0`, `npm.cmd`, Python `3.14`, Git `2.56.0`, Docker Desktop client `29.6.2` (daemon در sandbox در دسترس نیست). `gh` و `pnpm` نصب نیستند (پروژه از `npm` استفاده می‌کند).
- **مخزن GitHub:** `https://github.com/RezaAzarnia/fesgheli-shop`

## ۲. وضعیت Git و شاخه‌ها
- **`master`:** بدون تغییر (نباید بدون تأیید مالک merge شود)
- **`phase-3/catalogue-and-stock`:** `12a4ff0` (ارسال‌شده به GitHub)
- **`phase-4/orders`:** **`c6d79c1`** (ارسال‌شده به GitHub) — **CI Run 70 سبز روی هر ۷ Job:**
  - لینک: `https://github.com/RezaAzarnia/fesgheli-shop/actions/runs/52743063955`
  - `secrets`, `static-analysis`, `api` (957/957، Redis 8.2.13 probe 60/60), `storefront` (206/206), `panel` (56/56), `docker`, `windows-scripts`: همه `success`
- **شاخه فعال:** **`phase-5/daily-business`** (منشعب از `c6d79c1`) — شامل تغییرات ثبت‌نشده (uncommitted) فاز ۵.
- **نکته مهم درباره Tag بازگشت:** ایجاد `checkpoint/pre-phase-5-20261231` روی `c6d79c1` در داخل sandbox به دلیل مجوز فقط-خواندنی `.git/objects` انجام نشد؛ باید قبل از commit در محیط خارج از sandbox اجرا شود:
  ```powershell
  git tag -a checkpoint/pre-phase-5-20261231 c6d79c1 -m "Safe rollback point at verified Phase 4 HEAD (CI run 70 green)"
  ```

## ۳. وضعیت فازها
| فاز | وضعیت واقعی | شاخه / کامیت |
|---|---|---|
| فاز ۰ تا ۲ | تکمیل و در `master` | `master` |
| فاز ۳ (کاتالوگ، انبار، پنل طرح B، ورود ساده) | تکمیل، تست و ارسال‌شده؛ منتظر تأیید مالک برای merge | `phase-3/catalogue-and-stock` (`12a4ff0`) |
| فاز ۴ (سبد خرید، سفارش، پرداخت آزمایشی، پنل سفارش‌ها) | تکمیل، تست‌شده در CI Run 70 (هر ۷ Job سبز)؛ منتظر خرید آزمایشی و تأیید مالک برای merge | `phase-4/orders` (`c6d79c1`) |
| فاز ۵ (مدیریت تجاری و مالی) | **کدنویسی اصلی انجام شده (ثبت‌نشده)** — Unit/Lint/Typecheck/Build سبز؛ آزمون‌های DB/E2E و CI هنوز اجرا نشده‌اند | `phase-5/daily-business` (uncommitted) |
| فاز ۶ (محتوا، سئو، حذف داده‌های ساختگی) | آغاز نشده | — |
| فاز ۷ (آماده‌سازی Production) | آغاز نشده | — |

## ۴. پیشرفت فاز ۵ (روی شاخه `phase-5/daily-business`)
- ✅ **خرید و تأمین‌کنندگان:** migration `20261231100000_purchases_expenses`, `purchases.service.ts`, `Suppliers.tsx`, `Purchases.tsx`, `PurchaseNew.tsx`, `goods-picker.tsx`, `average-cost.test.ts` (3/3)
- ✅ **هزینه‌ها:** `expenses.service.ts`, `Expenses.tsx`, `jalali.ts` (unit tested)
- ✅ **Migration فاز ۵ تکمیلی:** `20261231110000_daily_business/migration.sql` + `schema.prisma` (`coupons`, `orders.channel`/`order_discount_irr`/`refunded_irr`, `order_items.order_discount_share_irr`/`returned_qty`, `returns`, `return_items`, `refunds`, `order_sms_templates`, `order_sms_log`)
- ✅ **تخفیف و کوپن:** `orders/discount.ts` + `discount.test.ts` (4/4), `coupons.service.ts`, `Coupons.tsx`, ادغام کوپن در `OrdersService.checkout`/`place` **و ورودی کد تخفیف در `front/src/pages/PaymentPage.tsx`**
- ✅ **فروش حضوری:** `in-store.service.ts`, `InStoreSale.tsx` (موجودی مشترک با اینترنتی، لغو کنترل‌شده)
- ✅ **مرجوعی و بازپرداخت:** `returns.service.ts`, `Returns.tsx` (با `useBooking`)، به‌روزرسانی `OrderPage.tsx`
- ✅ **گزارش‌های مالی و فروش + Excel:** `reports.service.ts` (استفاده از `writeWorkbook`), `Reports.tsx` (با `apiFile`)
- ✅ **مشتریان:** `customers.service.ts`, `Customers.tsx` (ماسک شماره بدون `customers.pii`)
- ✅ **قالب و لاگ پیامک سفارش:** `order-sms.service.ts`, `Messages.tsx` (پیش‌فرض خاموش، بدون ارسال واقعی)
- ✅ **آزمون‌های یکپارچه‌سازی نوشته‌شده:** `apps/api/test/auth/business.test.ts`, `apps/api/test/auth/daily-business.test.ts`, به‌روزرسانی `apps/api/test/auth/access.test.ts`
- ⏳ **باقیمانده فاز ۵:**
  1. جریان یک‌مرحله‌ای تعویض (`channel = EXCHANGE`) و Job ارسال SMS (پس از تأیید سرویس‌دهنده)
  2. بازسازی `apps/api/openapi.json`
  3. اجرای آزمون‌های DB (`business.test.ts`, `daily-business.test.ts`, `access.test.ts`, `schema-drift.mjs`) و E2E مرورگر
  4. Commit، Push و بررسی CI روی GitHub + بازبینی مستقل

## ۵. آخرین نتایج بررسی‌های اجراشده
- `apps/api`: `typecheck` ✅ | `lint` ✅ (0 errors, 0 warnings) | `build` ✅ | `test:unit` ✅ (**410/410** in 15 files)
- `apps/admin`: `lint` ✅ (0 errors) | `test:unit` ✅ (**18/18**) | `build` ✅ (473ms)
- `front`: `lint` ✅ (0 errors, warnings only) | `build` ✅ (2.61s)
- `scripts/check-ci.mjs` ✅ | `scripts/check-secrets.mjs` ✅ (0 secrets in 947 files)

## ۶. مشکلات باز و موارد نیازمند تصمیم مالک
- **Garnet Timeout:** روی این ماشین `D:\fesgheli-dev` وجود ندارد؛ روی CI Run 70 با Redis 8.2.13 تمامی ۶۰ بررسی `probe:redis --strict` موفق بوده‌اند. بررسی علت Timeout در Garnet باید روی رایانه‌ی دارای `D:\fesgheli-dev` انجام شود.
- **اجرای DB/Docker/Git:** برای ایجاد tag، commit، push و اجرای آزمون‌های یکپارچه‌سازی روی PostgreSQL/Redis نیاز به دسترسی نوشتن روی `.git`، روشن بودن Docker Desktop یا محیط `D:\fesgheli-dev`، و اتصال شبکه برای GitHub است.
- **تأییدهای لازم قبل از Launch:** merge فاز ۳ و ۴ با `master`، تنظیم روش ارسال واقعی، اطلاعات تماس/قوانین/تصاویر واقعی، قرارداد درگاه بانکی و پیامک واقعی.

## ۷. اقدام بعدی دقیق
1. خارج از sandbox: ایجاد tag `checkpoint/pre-phase-5-20261231` روی `c6d79c1`.
2. روشن کردن Docker Desktop (یا نصب محیط PostgreSQL/Redis) و اجرای `apps/api` migration + `schema-drift.mjs` + `npm test` (`business.test.ts`, `daily-business.test.ts`, `access.test.ts`, `orders.test.ts`).
3. تولید دوباره‌ی `apps/api/openapi.json`، رفع هر خطای احتمالی در DB/schema-drift/access، اضافه کردن ورودی کوپن در `front/src/pages/PaymentPage.tsx`.
4. Commit و Push به `phase-5/daily-business` و بررسی CI در GitHub، سپس ورود به فاز ۶.
