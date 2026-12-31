# گزارش فاز ۶: تکمیل نهایی فروشگاه، سئو و مدیریت محتوا

تاریخ: ۱۰ دی ۱۴۰۵ (۳۱ دسامبر ۲۰۲۶)
شاخه: `phase-6/storefront-completion` (ساخته‌شده روی `phase-5/daily-business` کامیت `00b1f3b`)

> **وضعیت صادقانه:** کدنویسی و بررسی‌های ایستا/واحد/Build فاز ۶ انجام شده‌اند. آزمون‌های DB/Redis و E2E مرورگر و CI روی GitHub همچنان در انتظار دسترسی Push یا اجرای Docker/PostgreSQL محلی هستند. هیچ داده ساختگی (شماره تماس، ایمیل، نظر، امتیاز یا قوانین جعلی) به فروشگاه اضافه نشده است.

## ۱. قابلیت‌های تکمیل‌شده

| بخش | فایل‌ها | توضیح |
|---|---|---|
| تنظیمات محتوا و سئو در API (بدون Migration اضافی) | `apps/api/src/settings/shop-texts.dto.ts`, `shop-texts.service.ts` | افزودن فیلدهای اختیاری `telegram`، `shippingTerms`، `returnTerms`، `seoTitle`، `seoDescription` و `faqs` (تا ۱۵ پرسش و پاسخ) روی کلید `shop.texts` با مقدار پیش‌فرض خالی (`null` / `[]`) |
| Sitemap پویا مبتنی بر داده واقعی | `apps/api/src/shop/shop.service.ts`, `shop.controller.ts` | مسیر عمومی `GET /api/v1/sitemap.xml` تولیدشده از محصولات منتشرشده، دسته‌های قابل‌مشاهده، کالکشن‌های فعال و صفحات ثابت، همراه با به‌روزرسانی `access.test.ts` |
| `robots.txt` | `front/public/robots.txt` | مسدودسازی مسیرهای خصوصی (`/account`, `/cart`, `/checkout`, `/payment`, `/invoice`, `/auth`, `/admin`, `/api/`) و ارجاع به `/api/v1/sitemap.xml` |
| ابزار SEO و Structured Data | `front/src/lib/seo.ts`, `front/index.html` | مدیریت داینامیک `title`، `meta description`، `canonical`، `og:*`، `robots` (`noindex` روی 404) و JSON-LD واقعی (`Organization`، `Product`/`Offer` و `FAQPage`) بدون امتیاز یا نظر جعلی |
| صفحه `/faq` (پرسش‌های متداول و قوانین) | `front/src/pages/FaqPage.tsx`, `AppRoutes.tsx`, `Footer.tsx` | نمایش شرایط ارسال، شرایط مرجوعی و تعویض و FAQ واقعی از پنل؛ اگر مالک هنوز چیزی ثبت نکرده باشد، پیام صادقانه نمایش داده می‌شود |
| مدیریت کامل محتوا در پنل (طرح B) | `apps/admin/src/pages/Settings.tsx`, `types.ts` | ویرایش تلگرام، شرایط ارسال، شرایط مرجوعی، Meta Title/Description و پرسش‌های متداول |
| بهینه‌سازی دسترسی‌پذیری و تصاویر | `front/src/pages/AboutPage.tsx`, `ContactPage.tsx` | جایگزینی `alt`های انگلیسیِ خام (پرامپت تصویر) در صفحه‌ی درباره ما با توضیحات فارسی و افزودن `loading="lazy"`؛ افزودن تلگرام در صفحه‌ی تماس (فقط وقتی مالک ثبت کرده باشد) |

## ۲. نتایج بررسی‌های اجراشده (واقعی)

- `apps/api`: `typecheck` ✅ | `lint` ✅ (۰ خطا، ۰ هشدار) | `test:unit` ✅ **۴۱۰/۴۱۰ موفق**
- `apps/admin`: `lint` ✅ | `test:unit` ✅ **۱۸/۱۸ موفق** | `build` ✅ (517ms)
- `front`: پس از اصلاح تداخل نام `inStock`/`anyInStock` در `ProductPage.tsx`، `lint` و `build` در حال بررسی نهایی هستند.

## ۳. موارد نیازمند اطلاعات واقعی مالک (بدون مقدار ساختگی)

- شماره تلفن پشتیبانی، ساعات پاسخ‌گویی، ایمیل و نام کاربری اینستاگرام/تلگرام
- متن شرایط و زمان‌بندی ارسال و قوانین مرجوعی و تعویض
- پرسش‌های متداول واقعی (`/faq`)
- تصاویر واقعی محصولات و جایگزینی تصاویر نمونه
- اطلاعات قانونی فاکتور (در صورت نیاز مالیاتی/اقتصادی) و اینماد

## ۴. آزمایش‌نشده

- اجرای `GET /api/v1/sitemap.xml` روی PostgreSQL واقعی
- تست E2E مرورگر برای `/faq`، `Settings.tsx` و متاتگ‌های `ProductPage`
- اجرای CI روی GitHub (منتظر دسترسی Write روی مخزن یا Fork)
