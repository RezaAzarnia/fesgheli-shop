# راهنمای استقرار، به‌روزرسانی، پشتیبان‌گیری و بازیابی Production

این سند زیرساخت آماده برای استقرار فروشگاه فسقلی را توضیح می‌دهد. **آماده‌سازی این فایل‌ها به معنی مجوز انتشار عمومی نیست**؛ خرید سرور، دامنه، فعال‌سازی پیامک و درگاه واقعی و انتشار عمومی نیازمند تأیید مالک هستند.

## ۱. پیش‌نیازهای سرور
- یک VPS لینوکس (Ubuntu 24.04 LTS یا Debian 12)، دست‌کم ۲ هسته CPU، ۴ گیگابایت RAM، ۴۰ گیگابایت SSD
- نصب Docker Engine و Docker Compose Plugin
- دامنه‌ی واقعی و رکورد DNS برای فروشگاه (`SHOP_DOMAIN`) و پنل مدیریت (`ADMIN_DOMAIN`) — **دو دامنه‌ی/زیردامنه‌ی جدا** (مطابق الزام `ADMIN_ORIGINS` در `apps/api/src/config/env.ts`)
- گواهی SSL/TLS معتبر (Let's Encrypt) در مسیر `/etc/letsencrypt/live/...`
- تصمیم ذخیره‌سازی تصاویر (`D-19`) قبل از فعال‌سازی `MEDIA_ROOT` در محیط Production

## ۲. تنظیم امن متغیرهای محیطی
1. فایل [prod.env.example](../infra/docker/prod.env.example) را در بیرون از مخزن به `/etc/fesgheli/prod.env` کپی کنید (`chmod 600`).
2. تمام رمزها و کلیدها را با `openssl rand -hex 32` تولید کنید (`AUTH_SECRET` و `DATA_ENCRYPTION_KEY` باید **متفاوت** باشند).
3. در `infra/docker/nginx.prod.conf` مقادیر `SHOP_DOMAIN` و `ADMIN_DOMAIN` را با دامنه‌های واقعی جایگزین کنید.
4. `SMS_PROVIDER=none` و `PAYMENT_PROVIDER=none` را تا زمان امضای قرارداد و تأیید مالک تغییر ندهید.

## ۳. Build و راه‌اندازی اولیه
```bash
npm --prefix front run build
npm --prefix apps/admin run build
docker compose --env-file /etc/fesgheli/prod.env -f infra/docker/compose.prod.yml up -d --build
```
بررسی سلامت:
- `https://SHOP_DOMAIN/api/v1/health/live`
- `https://SHOP_DOMAIN/api/v1/health/ready`
- `docker compose --env-file /etc/fesgheli/prod.env -f infra/docker/compose.prod.yml ps`

## ۴. پشتیبان‌گیری خودکار و بازیابی
- از اسکریپت [cron-backup.sh](../infra/backup/cron-backup.sh) و [backup.mjs](../infra/backup/backup.mjs) با رمزنگاری `age` استفاده کنید.
- **کلید خصوصی بازیابی** هرگز نباید روی همان سرور یا داخل Git باشد (D-22).
- هر شب از نسخه‌ی رمزشده یک کپی **خارج از سرور** (Object Storage یا سرور/دیسک جدا) ذخیره شود.
- دست‌کم ماهی یک بار بازیابی (Restore Drill) روی یک پایگاه داده‌ی جداگانه آزمایش شود.

## ۵. نظارت ساده
- مانیتورینگ بیرونی روی `GET /api/v1/health/ready` هر ۱ تا ۵ دقیقه (هشدار قطعی).
- بررسی دوره‌ای `docker compose ps` (healthcheck داخلی `api`، `worker`، `postgres` و `redis`).
- لاگ‌های Nginx با فرمت `path_only` ذخیره می‌شوند تا نام یا شماره‌ی مشتریان در Query String ثبت نشود.

## ۶. چک‌لیست قبل از انتشار عمومی (موانع باز)
- [ ] ادغام تأییدشده‌ی فازهای ۳ تا ۷ در `master` از طریق PR و CI کاملاً سبز
- [ ] تعیین وضعیت تصاویر و ذخیره‌سازی (`D-19`)
- [ ] تعیین محل دوم پشتیبان‌گیری و نگهبان کلید (`D-22`)
- [ ] تکمیل اطلاعات تماس، شرایط ارسال، مرجوعی، FAQ و تصاویر واقعی در پنل مدیریت
- [ ] قرارداد و تأیید مالک برای درگاه بانکی (`D-07`) و سرویس پیامک (`D-06`)
- [ ] بررسی حقوقی فاکتور و نگهداری داده‌ها (`D-16` و `D-23`)
- [ ] انجام آزمون نفوذ و بررسی نهایی امنیت قبل از باز کردن عمومی
