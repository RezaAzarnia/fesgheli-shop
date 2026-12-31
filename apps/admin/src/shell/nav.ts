import type { IconName } from '../ui/paths'

export type NavPage = { to: string; title: string; need: string; words?: string }
export type Section = { key: string; title: string; icon: IconName; to?: string; need?: string; pages?: NavPage[]; later?: true }
/** The nine sections of the panel. "later" ones have no page yet: they are named, not opened. */
export const SECTIONS: Section[] = [
  { key: 'home', title: 'داشبورد', icon: 'home', to: '/', need: 'dashboard.read' },
  { key: 'products', title: 'محصولات', icon: 'shirt', pages: [
    { to: '/products', title: 'فهرست محصولات', need: 'catalog.read', words: 'کالا' }, { to: '/products/new', title: 'محصول تازه', need: 'catalog.write', words: 'ثبت افزودن' },
    { to: '/categories', title: 'دسته‌ها', need: 'catalog.read' }, { to: '/collections', title: 'کالکشن‌ها', need: 'catalog.read', words: 'مجموعه' }, { to: '/brands', title: 'برندها', need: 'catalog.read' },
    { to: '/colors', title: 'رنگ‌ها', need: 'catalog.read' }, { to: '/sizes', title: 'سایز و راهنما', need: 'catalog.read', words: 'سایزها اندازه' }, { to: '/attributes', title: 'ویژگی‌ها', need: 'catalog.read', words: 'پارچه فصل مناسبت' },
  ] },
  { key: 'stock', title: 'انبار', icon: 'box', pages: [
    { to: '/stock', title: 'موجودی', need: 'inventory.read' }, { to: '/purchases', title: 'خرید کالا', need: 'purchases.manage', words: 'ورود جنس رسید فاکتور خرید' }, { to: '/suppliers', title: 'تأمین‌کنندگان', need: 'purchases.manage', words: 'بنکدار تولیدی' }, { to: '/stock/moves', title: 'گردش کالا', need: 'inventory.read', words: 'حرکت سابقه' }, { to: '/stock/count', title: 'انبارگردانی', need: 'inventory.adjust', words: 'شمارش' }, { to: '/excel', title: 'ورود و خروج اکسل', need: 'catalog.import', words: 'excel فایل قیمت گروهی' },
  ] },
  { key: 'orders', title: 'سفارش‌ها', icon: 'bag', pages: [
    { to: '/orders', title: 'فهرست سفارش‌ها', need: 'orders.read', words: 'فروش بسته‌بندی ارسال پرداخت' },
    { to: '/in-store', title: 'فروش حضوری', need: 'orders.create', words: 'صندوق نقد کارتخوان مغازه' },
    { to: '/returns', title: 'مرجوعی و بازپرداخت', need: 'returns.manage', words: 'برگشت کالا عودت پول' },
  ] },
  { key: 'customers', title: 'مشتریان', icon: 'users', pages: [{ to: '/customers', title: 'فهرست مشتریان', need: 'customers.read', words: 'خریداران شماره' }] },
  { key: 'discounts', title: 'تخفیف‌ها', icon: 'percent', pages: [{ to: '/coupons', title: 'کدهای تخفیف', need: 'coupons.manage', words: 'کوپن درصد' }] },
  { key: 'money', title: 'امور مالی', icon: 'coins', pages: [{ to: '/expenses', title: 'هزینه‌ها', need: 'expenses.manage', words: 'اجاره حقوق خرج' }] },
  { key: 'reports', title: 'گزارش‌ها', icon: 'chart', pages: [{ to: '/reports', title: 'فروش و سود', need: 'reports.read', words: 'گزارش اکسل پرفروش' }] },
  { key: 'settings', title: 'تنظیمات', icon: 'gear', pages: [
    { to: '/settings', title: 'فروشگاه', need: 'settings.write', words: 'متن تماس تلفن اینستاگرام' }, { to: '/settings/shipping', title: 'روش‌های ارسال', need: 'settings.write', words: 'پست پیک هزینه' }, { to: '/settings/messages', title: 'پیامک سفارش‌ها', need: 'messages.manage', words: 'sms اطلاع‌رسانی' }, { to: '/staff', title: 'کاربران و دسترسی', need: 'staff.manage', words: 'همکار نقش' }, { to: '/audit', title: 'سابقه‌ی کارها', need: 'audit.read', words: 'امنیت' }, { to: '/account', title: 'حساب من', need: '', words: 'گذرواژه دستگاه' },
  ] },
]
export const allowed = (can: (p: string) => boolean) => SECTIONS.flatMap((s): Section[] => {
  if (s.later) return [s]
  if (!s.pages) return !s.need || can(s.need) ? [s] : []
  const pages = s.pages.filter((p) => !p.need || can(p.need))
  return pages.length ? [{ ...s, pages }] : []
})
/** The entry a page belongs to: the longest address that begins it. */
export function hereOf(path: string): { section: string; page: string } {
  let best = { section: 'home', page: '/' }
  for (const s of SECTIONS) for (const p of s.pages ?? []) if ((path === p.to || path.startsWith(`${p.to}/`)) && p.to.length > best.page.length) best = { section: s.key, page: p.to }
  return best
}
