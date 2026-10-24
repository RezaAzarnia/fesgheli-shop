import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Icon } from '../common/Icon'
import type { IconName } from '../common/iconPaths'
import { useToast } from '../../context/toast'

const SERVICES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'spa', title: '۱۰۰٪ پنبه ارگانیک', text: 'لطیف برای پوست حساس کودک' },
  { icon: 'local_shipping', title: 'ارسال سریع سراسری', text: 'بسته‌بندی بهداشتی و ایمن' },
  { icon: 'verified_user', title: 'ضمانت اصالت و سلامت', text: '۷ روز فرصت بازگشت بی‌قیدوشرط' },
  { icon: 'support_agent', title: 'پشتیبانی تلفنی و واتساپ', text: 'پاسخگویی ۹ صبح تا ۹ شب' },
]

// FAQ, size-guide and policy pages have no approved UI source yet; they route to the
// contact page (see docs/routes-map.md).
const QUICK_LINKS = [
  { label: 'جدیدترین محصولات', to: '/shop' },
  { label: 'کالکشن نوزادی', to: '/category/newborn' },
  { label: 'حراج فصل و تخفیف‌ها', to: '/shop?discount=1' },
  { label: 'راهنمای ست هدیه نوزاد', to: '/category/hospital-set' },
]
const SERVICE_LINKS = [
  { label: 'پرسش‌های متداول', to: '/contact' },
  { label: 'راهنمای سایزبندی استاندارد', to: '/contact' },
  { label: 'رویه‌های ارسال و رهگیری', to: '/contact' },
  { label: 'شرایط تعویض و مرجوعی', to: '/contact' },
]
const SOCIAL: { icon: IconName; label: string }[] = [
  { icon: 'alternate_email', label: 'اینستاگرام' },
  { icon: 'chat', label: 'پیام' },
  { icon: 'call', label: 'تلفن' },
]

/** Global storefront footer — reproduced from ui/index/code.html. */
export function Footer() {
  const { showToast } = useToast()
  const [contact, setContact] = useState('')

  const subscribe = (e: FormEvent) => {
    e.preventDefault()
    if (!contact.trim()) return
    setContact('')
    showToast('عضویت ثبت شد (نسخه نمایشی — پیامی ارسال نمی‌شود).')
  }

  return (
    <footer className="w-full bg-surface-ivory border-t border-border-warm" style={{ backgroundColor: 'rgb(245, 233, 221)', borderTop: '1px solid rgb(233, 217, 202)' }}>
      <div className="max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-space-xl">
        <div
          className="bg-[#EFE6DB]/50 border border-border-warm rounded-2xl p-space-md md:p-space-lg mb-space-xl"
          style={{ backgroundColor: 'rgb(250, 242, 232)', border: '1px solid rgb(233, 217, 202)' }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-lg">
            {SERVICES.map((s) => (
              <div key={s.title} className="flex flex-col items-center text-center gap-2">
                <div className="w-12 h-12 rounded-full bg-white border border-border-warm flex items-center justify-center text-accent-terracotta shadow-sm">
                  <Icon name={s.icon} className="text-[24px]" />
                </div>
                <h4 className="font-title-card text-title-card text-text-espresso font-bold">{s.title}</h4>
                <p className="font-caption text-caption text-text-cocoa">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-space-xl py-space-lg">
          <div className="md:col-span-4 flex flex-col gap-space-sm">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-accent-terracotta text-on-primary flex items-center justify-center">
                <Icon name="child_care" className="text-[18px]" />
              </div>
              <span className="font-headline-md text-headline-md text-text-espresso font-bold">فسقلی</span>
            </div>
            <p className="font-body-sm text-body-sm text-text-roasted leading-relaxed">
              فروشگاه تخصصی پوشاک دست‌دوز و ارگانیک نوزاد و کودک؛ خلق تجربه‌ای آرام، طبیعی و ماندگار با الهام از الیاف پنبه‌ای خالص و طراحی مینیمال برای آسایش فرزندان ایران‌زمین.
            </p>
            <div className="flex items-center gap-3 pt-2">
              {SOCIAL.map((s) => (
                <Link
                  key={s.label}
                  to="/contact"
                  className="w-8 h-8 rounded-full bg-surface-container hover:bg-accent-terracotta hover:text-white text-text-espresso flex items-center justify-center transition-colors"
                  aria-label={s.label}
                >
                  <Icon name={s.icon} className="text-[18px]" />
                </Link>
              ))}
            </div>
          </div>
          <div className="md:col-span-2 flex flex-col gap-space-sm">
            <h5 className="font-title-card text-title-card text-text-espresso font-bold">دسترسی سریع</h5>
            <ul className="flex flex-col gap-space-xs">
              {QUICK_LINKS.map((l) => (
                <li key={l.label} className="font-body-sm text-body-sm text-text-cocoa hover:text-accent-terracotta-deep transition-colors">
                  <Link to={l.to}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-3 flex flex-col gap-space-sm">
            <h5 className="font-title-card text-title-card text-text-espresso font-bold">خدمات مشتریان</h5>
            <ul className="flex flex-col gap-space-xs">
              {SERVICE_LINKS.map((l) => (
                <li key={l.label} className="font-body-sm text-body-sm text-text-cocoa hover:text-accent-terracotta-deep transition-colors">
                  <Link to={l.to}>{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="md:col-span-3 flex flex-col gap-space-sm">
            <h5 className="font-title-card text-title-card text-text-espresso font-bold">خبرنامه فسقلی</h5>
            <p className="font-body-sm text-body-sm text-text-roasted leading-relaxed">با عضویت در خبرنامه از آغاز جشنواره‌ها و کد تخفیف‌های هفتگی مطلع شوید.</p>
            <form className="flex items-center gap-2 mt-2" onSubmit={subscribe}>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                aria-label="شماره تماس یا ایمیل"
                placeholder="شماره تماس یا ایمیل شما..."
                className="bg-surface-container-low flex-1 min-w-0 px-space-md py-2 rounded-full border border-border-warm font-body-sm text-body-sm text-text-espresso placeholder-text-cocoa focus:outline-none focus:ring-1 focus:ring-accent-terracotta"
              />
              <button
                type="submit"
                className="px-space-md py-2 bg-accent-terracotta-deep text-on-primary rounded-full font-label-md text-label-md hover:bg-primary transition-colors flex items-center justify-center font-medium shadow-sm"
              >
                عضویت
              </button>
            </form>
          </div>
        </div>
        <div
          className="pt-space-md mt-space-lg border-t border-border-warm flex flex-col sm:flex-row items-center justify-between text-text-cocoa font-caption text-caption gap-space-sm"
          style={{ borderTop: '1px solid rgb(233, 217, 202)' }}
        >
          <span className="text-right">تمامی حقوق مادی و معنوی این سامانه متعلق به فروشگاه فسقلی است © ۱۴۰۳</span>
          <span className="text-left">طراحی و اجرا با احترام به لطافت کودکی</span>
        </div>
      </div>
    </footer>
  )
}
