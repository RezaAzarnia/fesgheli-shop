# گزارش فاز ۷: آماده‌سازی Production

تاریخ: ۱۰ دی ۱۴۰۵ (۳۱ دسامبر ۲۰۲۶)
شاخه: `phase-7/production-readiness` (ساخته‌شده روی `phase-6/storefront-completion` کامیت `6848ff9`)

> **وضعیت صادقانه:** قالب‌های استقرار، Reverse Proxy امن، متغیرهای محیطی، اسکریپت پشتیبان‌گیری رمزشده و راهنمای استقرار آماده شده‌اند. **هیچ سروری خریداری نشده، هیچ دامنه‌ای متصل نشده و درگاه/پیامک واقعی همچنان خاموش هستند.** آماده‌سازی Production به معنی مجوز انتشار عمومی نیست.

## ۱. فایل‌های ایجادشده
- [compose.prod.yml](../infra/docker/compose.prod.yml): Docker Compose hardened برای Production (digestهای ثابت PostgreSQL 18.7 و Redis 8، شبکه‌ی داخلی `data`، `read_only`، `cap_drop: [ALL]`، healthcheck روی `api`/`worker`/`postgres`/`redis` و سرویس `nginx`).
- [nginx.prod.conf](../infra/docker/nginx.prod.conf): تنظیمات Reverse Proxy با HTTPS/TLS 1.2+، HSTS، هدرهای امنیتی، جداسازی کامل دامنه‌ی فروشگاه و پنل، rate-limit، و لاگ `path_only` (حذف Query String برای حفظ حریم خصوصی).
- [prod.env.example](../infra/docker/prod.env.example): الگوی متغیرهای محیطی بدون هیچ مقدار واقعی/محرمانه.
- [cron-backup.sh](../infra/backup/cron-backup.sh): wrapper امن پشتیبان‌گیری خودکار با `set -euo pipefail` و رمزنگاری `age`.
- [PRODUCTION_DEPLOYMENT_FA.md](PRODUCTION_DEPLOYMENT_FA.md): راهنمای فارسی نصب، استقرار، به‌روزرسانی، پشتیبان‌گیری، بازیابی، نظارت ساده و چک‌لیست قبل از Launch.

## ۲. رعایت الزامات امنیتی واقعی (`apps/api/src/config/env.ts`)
- `NODE_ENV=production`، `SWAGGER_ENABLED=false`، `TRUST_PROXY_HOPS=1` و `TRUSTED_PROXIES=172.28.0.10` مطابق IP ثابت Nginx.
- `SMS_PROVIDER=none` و `PAYMENT_PROVIDER=none` (مسیرهای واقعی تا تأیید مالک خاموش‌اند).
- `MEDIA_ROOT` عمداً تنظیم نشده است تا زمانی که تصمیم `D-19` درباره محل ذخیره‌سازی تصاویر توسط مالک گرفته شود (کد `env.ts` خط ۹۰ وجود آن را در Production رد می‌کند).

## ۳. آزمایش‌نشده
- اجرای واقعی `docker compose -f infra/docker/compose.prod.yml up` (نیازمند سرور/Docker daemon فعال، دامنه‌ی واقعی و گواهی TLS).
- تست Restore Drill روی سرور واقعی و اتصال درگاه/پیامک واقعی.
- آزمون نفوذ خارجی.

## ۴. موارد نیازمند تأیید مالک قبل از Launch
- خرید سرور و دامنه واقعی
- تصمیم `D-19` (محل ذخیره‌سازی تصاویر در Production)
- تصمیم `D-22` (محل دوم پشتیبان‌گیری خارج از سرور و نگهبان کلید خصوصی)
- انتخاب و قرارداد درگاه بانکی (`D-07`) و سرویس پیامک (`D-06`)
- تأیید ادغام شاخه‌ها در `master` پس از سبز شدن CI
