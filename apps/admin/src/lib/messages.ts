import type { ApiError } from './api'

const CODES: Record<string, string> = {
  NO_ANSWER: 'پاسخی از سرور نرسید. اتصال را بررسی کنید و دوباره بزنید.', ABORTED: 'کار نیمه‌کاره ماند. دوباره بزنید.', TOO_MANY: 'تعداد ردیف‌ها بیش از اندازه است.',
  INVALID_CREDENTIALS: 'ایمیل یا گذرواژه درست نیست.', PASSWORD_WRONG: 'گذرواژه درست نیست.', LOGIN_EXPIRED: 'زمان ورود گذشت. از گذرواژه شروع کنید.', MFA_INVALID: 'کد درست نیست یا قبلاً به کار رفته است. کد بعدی برنامه را بنویسید.',
  UNAUTHENTICATED: 'از پنل بیرون آمده‌اید. دوباره وارد شوید.', CSRF_REFUSED: 'صفحه را دوباره باز کنید و کار را تکرار کنید.', ORIGIN_REFUSED: 'پنل از این نشانی پذیرفته نمی‌شود.', FORBIDDEN: 'دسترسی این کار را ندارید.', REAUTH_REQUIRED: 'برای این کار باید دوباره تأیید کنید که خودتان هستید.',
  SETUP_LINK_INVALID: 'این پیوند دیگر کار نمی‌کند. پیوند تازه بخواهید.', NOT_FOUND: 'پیدا نشد. شاید نشانی اشتباه باشد.',
  VERSION_CONFLICT: 'هم‌زمان کس دیگری این را عوض کرده است.', DUPLICATE: 'این نام یا کد قبلاً به کار رفته است.', INVALID_STATE: 'در وضعیت فعلی این کار شدنی نیست.', LIST_FULL: 'این فهرست پر است.', IN_USE: 'این مورد در جایی به کار رفته است.',
  CATEGORY_LEVELS: 'دسته‌ها فقط دو سطح دارند.', SIZE_SYSTEM_FIXED: 'نظام سایز این محصول دیگر عوض نمی‌شود.', PUBLISHED_INCOMPLETE: 'محصول منتشرشده باید کامل بماند. اول انتشارش را بردارید.', INCOMPLETE: 'محصول هنوز برای انتشار کامل نیست.',
  TOO_MANY_ROWS: 'فایل بیش از اندازه ردیف دارد. یک دسته را انتخاب کنید.',
  STOCK_MOVED: 'موجودی در همین فاصله عوض شده است. عدد تازه را ببینید و دوباره ثبت کنید.', ALREADY_COUNTED: 'موجودی اولیه قبلاً ثبت شده است.', NOT_ENOUGH_STOCK: 'موجودی نمی‌تواند کمتر از صفر یا کمتر از تعداد رزروشده شود.', KEY_REUSED: 'این درخواست قبلاً با محتوای دیگری فرستاده شده است. دوباره شروع کنید.',
  PAYMENT_UNKNOWN: 'درگاه هنوز نگفته است که پول این سفارش پرداخت شده یا نه.', OUT_OF_STOCK: 'موجودی انبار برای این سفارش کافی نیست.',
  REFUND_EXCEEDS_DUE: 'مبلغ بازپرداخت نمی‌تواند از مبلغ بدهکار به مشتری بیشتر باشد.',
  COUPON_INVALID: 'کد تخفیف نامعتبر یا منقضی است.', COUPON_MIN_NOT_MET: 'مبلغ سفارش کمتر از حداقل خرید این کد تخفیف است.', COUPON_EXHAUSTED: 'سقف استفاده از این کد تخفیف پر شده است.', COUPON_LIMIT_REACHED: 'شما قبلاً از این کد تخفیف استفاده کرده‌اید.', COUPON_NOT_APPLICABLE: 'این کد تخفیف روی این سفارش قابل اعمال نیست.',
  VALIDATION_FAILED: 'بعضی خانه‌ها درست پر نشده است.', RATE_LIMITED: 'درخواست‌ها زیاد شد. کمی بعد دوباره بزنید.', BUSY: 'سرور مشغول فایل دیگری است. چند لحظه بعد دوباره بزنید.', MEDIA_UNAVAILABLE: 'جای نگهداری عکس روی سرور تنظیم نشده است.',
  REQUEST_TIMEOUT: 'کار بیش از اندازه طول کشید. دوباره بزنید.', UNAVAILABLE: 'سرویس موقتاً در دسترس نیست.', EMAIL_IN_USE: 'این ایمیل از قبل حساب دارد.', NOT_YOURSELF: 'این کار را روی حساب خودتان نمی‌توانید بکنید؛ مالک دیگری باید انجامش بدهد.', BAD_REQUEST: 'سرور این درخواست را نتوانست بخواند. صفحه را دوباره باز کنید.', BODY_TOO_LARGE: 'فایل بزرگ‌تر از اندازه‌ی مجاز است.', UNSUPPORTED_MEDIA_TYPE: 'نوع فایل پذیرفته نمی‌شود.',
}
const FIELDS: Record<string, string> = {
  MISSING: 'این خانه لازم است.', DUPLICATE: 'قبلاً به کار رفته است.', UNKNOWN: 'پیدا نشد.', HIDDEN: 'پنهان شده است و برای تازه‌ها انتخاب نمی‌شود.', MATCHES: 'شکل نوشته درست نیست.', MAX_LENGTH: 'بیش از اندازه بلند است.', IS_LENGTH: 'طولش درست نیست.', IS_EMAIL: 'ایمیل درست نیست.', MIN: 'عدد کوچک‌تر از حد مجاز است.', MAX: 'عدد بزرگ‌تر از حد مجاز است.',
  NOT_HIGHER: 'قیمت پیش از تخفیف باید از قیمت فروش بیشتر باشد.', WHOLE_TOMAN: 'قیمت باید به تومانِ کامل باشد.', TOO_SHORT: 'گذرواژه دست‌کم ۱۲ نویسه می‌خواهد.', TOO_COMMON: 'این گذرواژه را زیاد به کار می‌برند. چیز دیگری انتخاب کنید.', TOO_LONG: 'بیش از اندازه بلند است.', TOO_PERSONAL: 'گذرواژه نباید نام یا ایمیل شما را داشته باشد.', FIXED: 'دیگر عوض نمی‌شود.', RANGE: 'بیرون از بازه‌ی مجاز است.', OTHER_BRAND: 'برای برند دیگری است.', UNKNOWN_FIELD: 'این خانه پذیرفته نمی‌شود.', WRONG: 'درست نیست.', EMPTY: 'خالی است.', OWNER_ONLY: 'فقط برای مالک است.', ONLY_WITH_SHIPPED: 'کد رهگیری فقط همراه ارسال ثبت می‌شود.',
}
/** The id finds the request in the log of the server, for a fault that nobody at the desk can explain. */
export const say = (e: ApiError) => CODES[e.code] ?? `${e.status >= 500 ? 'خطایی در سرور رخ داد.' : 'این کار انجام نشد.'}${e.requestId ? ` شناسه‌ی پیگیری: ${e.requestId}` : ''}`
/** The first fault of each field, by the name the server uses. */
export const faults = (e: ApiError): Record<string, string> => Object.fromEntries([...e.fields].reverse().map((f) => [f.field, FIELDS[f.code] ?? 'درست نیست.']))
export const NEEDS: Record<string, string> = { primaryCategoryId: 'دسته‌ی اصلی', media: 'دست‌کم یک عکس آماده', variants: 'رنگ، سایز و قیمت', sizeChecked: 'تأیید سایز' }
export const REASONS: Record<string, string> = { INITIAL: 'موجودی اولیه', RECEIPT: 'رسیدن کالا', ADJUSTMENT: 'اصلاح', DAMAGE: 'آسیب یا گم‌شدن', SALE: 'فروش', RETURN: 'برگشت', COUNT: 'انبارگردانی' }
export const EXPENSES = { RENT: 'اجاره', SALARY: 'حقوق', PACKAGING: 'بسته‌بندی', SHIPPING: 'ارسال', ADVERTISING: 'تبلیغات', BILLS: 'قبض و اینترنت', OTHER: 'چیزهای دیگر' } as const
export const GENDER = [['GIRLS', 'دخترانه'], ['BOYS', 'پسرانه'], ['UNISEX', 'یونی‌سکس']] as const
export const GROUPS = [['FABRIC', 'پارچه'], ['SEASON', 'فصل'], ['OCCASION', 'مناسبت']] as const
export const KINDS = [['AGE', 'سن'], ['NUMBER', 'عدد'], ['TEXT', 'حروف'], ['HEIGHT', 'قد'], ['FREE', 'آزاد (فری‌سایز)']] as const
