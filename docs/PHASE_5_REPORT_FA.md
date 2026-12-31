# گزارش فاز ۵: مدیریت تجاری و مالی (در حال تکمیل / منتظر آزمون روی پایگاه داده و CI)

تاریخ: ۱۰ دی ۱۴۰۵ (۳۱ دسامبر ۲۰۲۶)
شاخه: `phase-5/daily-business` (ساخته‌شده روی `phase-4/orders` کامیت `c6d79c1` با CI سبز در Run 70)

> **وضعیت صادقانه:** کدنویسی بخش‌های اصلی فاز ۵ (سرور + پنل مدیریت طرح B) انجام شده، و تمامی بررسی‌های ایستا، Typecheck، Lint، Build و آزمون‌های واحد (Unit) موفق بوده‌اند. **آزمون‌های یکپارچه‌سازی PostgreSQL/Redis، آزمون مرورگر E2E و اجرای CI روی GitHub هنوز روی این محیط اجرا نشده‌اند** زیرا روی این رایانه `D:\fesgheli-dev` (PostgreSQL/Garnet) نصب نیست و نوشتن داخل `.git` / Push نیازمند اجرای خارج از sandbox است.

## ۱. قابلیت‌های تکمیل‌شده (کد)

| بخش | Backend (`apps/api`) | پنل مدیریت (`apps/admin` — طرح B RTL) |
|---|---|---|
| خرید و تأمین‌کنندگان | `suppliers`, `purchases`, `purchase_items`، میانگین متحرک قیمت خرید، تقسیم هزینه‌ی حمل، لغو کنترل‌شده، عدم دسترسی انباردار به قیمت خرید (D-29) | `Suppliers.tsx`, `Purchases.tsx`, `PurchaseNew.tsx`, `goods-picker.tsx` |
| هزینه‌ها | `expenses` با ثبت یکتا (`Idempotency-Key`)، ویرایش با کنترل نسخه، لغو با دلیل | `Expenses.tsx` (تقویم شمسی) |
| فروش حضوری | `channel = IN_STORE` روی جدول `orders`، موجودی مشترک با فروش اینترنتی (عدم فروش کالاهای رزروشده)، روش نقد/کارت‌خوان، تخفیف کل، لغو کنترل‌شده با برگشت موجودی | `InStoreSale.tsx` |
| تخفیف و کد تخفیف | `coupons` (درصدی و مبلغ ثابت)، حداقل خرید، سقف تخفیف، سقف کل و برای هر مشتری بدون ستون شمارنده (ADR 0018 #6)، حداقل ۱۰٬۰۰۰ ریال مبلغ قابل پرداخت، ادغام در `OrdersService` (`checkout` و `place`) و تقسیم دقیق روی ردیف‌ها | `Coupons.tsx` |
| مرجوعی و بازپرداخت | `returns`, `return_items`, `refunds`، ثبت درخواست، تأیید/رد، تفکیک کالای سالم و آسیب‌دیده، بدهکار شدن سفارش، ثبت بازپرداخت واقعی (`refunds.approve` با `useBooking`) | `Returns.tsx` + به‌روزرسانی پیام `OrderPage.tsx` |
| گزارش‌های مالی و فروش | فروش روزانه/ماهانه/سالانه (شمسی تهران)، تفکیک اینترنتی و حضوری، بهای تمام‌شده از `unit_cost_irr` منجمدشده (تغییر قیمت خرید امروز سود دیروز را عوض نمی‌کند)، شمارش شفاف ردیف‌های بدون قیمت خرید، سود ناخالص و پس از هزینه‌ها (فقط با `costs.read`)، پرفروش‌ترین‌ها، خروجی Excel | `Reports.tsx` |
| مشتریان | فهرست و جست‌وجوی مشتریان با مخفی‌سازی شماره بدون `customers.pii`، تعداد سفارش و جمع خرید | `Customers.tsx` |
| زیرساخت پیامک سفارش | `order_sms_templates` و `order_sms_log` با کلید یکتا `(order_id, event)` برای جلوگیری از ارسال تکراری، ذخیره نکردن شماره موبایل در لاگ، **پیش‌فرض خاموش** | `Messages.tsx` |

## ۲. قابلیت‌های باقیمانده برای تکمیل کامل فاز ۵

- پیاده‌سازی جریان یک‌مرحله‌ای تعویض (`channel = EXCHANGE`) در UI (ساختار پایگاه داده و ستون `exchange_for_order_id` آماده است).
- پیاده‌سازی Job ارسال واقعی پیامک سفارش (متصل به بودجه ADR 0008، پس از انتخاب سرویس‌دهنده و تأیید مالک).
- بازبینی مستقل امنیتی و مالی (پول، موجودی، مرجوعی، تخفیف) پس از اجرای آزمون‌های DB.
- تولید دوباره‌ی `apps/api/openapi.json` پس از بالا آمدن API با پایگاه داده.
- اجرای آزمون‌های یکپارچه‌سازی `business.test.ts` و `daily-business.test.ts` و `orders.test.ts` روی PostgreSQL 18 و Redis 8.
- اجرای آزمون‌های مرورگر E2E پنل (`apps/admin`) و فروشگاه (`front`).
- Commit، Push به `phase-5/daily-business` و بررسی نتیجه CI در GitHub.

## ۳. نتایج آزمون‌های اجراشده (واقعی)

| پروژه | دستور | نتیجه |
|---|---|---|
| `apps/api` | `npm run typecheck` | ✅ موفق (۰ خطا) |
| `apps/api` | `npm run lint` (`--deny-warnings`) | ✅ موفق (۰ خطا، ۰ هشدار روی ۲۰۲ فایل) |
| `apps/api` | `npm run build` | ✅ موفق |
| `apps/api` | `npm run test:unit` | ✅ **۱۵ از ۱۵ فایل، ۴۱۰ از ۴۱۰ آزمون موفق** (`discount.test.ts`, `average-cost.test.ts`, `modules.test.ts`, `redact.test.ts`, `permission-matrix.test.ts`, ...) |
| `apps/admin` | `npm run lint` | ✅ موفق (۰ خطا روی ۷۸ فایل) |
| `apps/admin` | `npm run test:unit` | ✅ **۱۸ از ۱۸ آزمون موفق** (شامل `audit-names.test.ts` برای اکشن‌های فاز ۵) |
| `apps/admin` | `npm run build` | ✅ موفق (473ms) |
| `front` | `npm run build` | ✅ موفق (پیش از شروع تغییرات فاز ۵) |
| ریشه | `node scripts/check-ci.mjs` | ✅ موفق |
| ریشه | `node scripts/check-secrets.mjs` | ✅ موفق (۰ راز در ۹۴۷ فایل و تاریخچه) |

## ۴. آزمایش‌نشده در این نشست

- آزمون‌های DB/API (`business.test.ts`, `daily-business.test.ts`, `orders.test.ts`, `access.test.ts`, `schema-drift.mjs`) — نیازمند PostgreSQL و Redis.
- آزمون مرورگر E2E (`apps/admin/e2e/business.cjs` و صفحات جدید).
- CI روی GitHub (هنوز Commit/Push نشده است).
- رفتار Garnet روی این رایانه (`D:\fesgheli-dev` وجود ندارد).

## ۵. خطاهای پیدا و اصلاح‌شده

1. `customers.service.ts`: مدل `Customer` فیلدهای `firstName`/`lastName` دارد و `phone` می‌تواند `null` باشد؛ اصلاح شد.
2. `order-sms.dto.ts`: import استفاده‌نشده‌ی `IsOptional` حذف شد.
3. `orders.dto.ts`: جلوگیری از تکرار property هنگام ویرایش `OrderDto` و `AdminOrderDto`.
4. `InStoreSale.tsx`: import جاافتاده‌ی `Failed` اضافه شد.
5. `Reports.tsx`: مدیریت دقیق `string | null` و استفاده از `apiFile` به‌جای لینک مستقیم برای دانلود Excel با احراز هویت و پشتیبانی از `REAUTH_REQUIRED`.
6. `Returns.tsx`: استفاده از `useBooking('/admin/refunds')` برای ارسال خودکار `Idempotency-Key` و جلوگیری از بازپرداخت تکراری هنگام قطع ارتباط.
7. `Coupons.tsx`: انتقال مقداردهی اولیه‌ی تاریخ‌ها به `useState(() => ...)` برای رعایت قانون purity در React.
8. `Messages.tsx`: جایگزینی آیکون ناموجود `mail` با `bell`.
9. `OrderPage.tsx`: به‌روزرسانی پیام قدیمی درباره نبودن امکان بازپرداخت.

## ۶. مرحله بعدی

1. اجرای Docker یا PostgreSQL/Redis محلی (یا Push به شاخه `phase-5/daily-business` برای اجرای CI GitHub) جهت اجرای آزمون‌های DB، `schema-drift.mjs`، `access.test.ts`، `daily-business.test.ts` و تولید `openapi.json`.
2. بازبینی و رفع یافته‌های احتمالی فاز ۵ و آغاز فاز ۶ (مدیریت محتوا، سئو، حذف اطلاعات ساختگی، بررسی تجربه کاربری).
