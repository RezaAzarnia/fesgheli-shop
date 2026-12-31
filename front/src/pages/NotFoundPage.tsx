import { Link } from 'react-router'
import { Icon } from '../components/common/Icon'
import { useSeo } from '../lib/seo'

/** «/404» and every unknown route — ui/_11. */
export function NotFoundPage() {
  useSeo({ title: 'صفحه پیدا نشد | فسقلی', noindex: true })
  return (
    <main className="main-trim w-full bg-bg-canvas min-h-screen">
      <section className="relative w-full overflow-hidden bg-[#FEF8F3] py-12 lg:py-16 flex items-center justify-center">
        <div className="relative max-w-2xl w-full mx-auto px-margin md:px-margin-tablet flex flex-col items-center text-center">
          <div className="flex flex-col items-center gap-space-xs mb-6">
            <h1 className="font-headline-lg text-headline-lg sm:text-[32px] text-text-espresso font-bold tracking-tight leading-snug">اوه! این صفحه پیدا نشد</h1>
            <p className="font-body-md text-body-md text-on-surface-variant max-w-[520px] leading-relaxed mx-auto">
              به نظر می‌رسد کمی از مسیر دور شده‌اید، اما هنوز می‌توانید به دنیای لطیف فسقلی برگردید.
            </p>
          </div>
          <div className="relative mb-8 rounded-3xl overflow-hidden bg-surface-cream shadow-[0_12px_36px_rgba(142,76,55,0.08)] ring-1 ring-[#8e4c37]/10 w-full mx-auto max-w-2xl">
            <img
              alt="مکعب‌های چوبی بزرگ ۴۰۴ با اعداد سفالی تراش‌خورده در پیش‌زمینه و خرس بافتنی و پاپوش‌های نوزادی در پس‌زمینه بوتیک فسقلی"
              className="w-full h-auto object-cover select-none"
              loading="eager"
              src="/assets/images/pages/404-blocks.jpg"
            />
            <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/10 to-transparent pointer-events-none"></div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-space-md w-full sm:w-auto">
            <Link
              className="group inline-flex items-center justify-center gap-space-xs px-8 py-3.5 rounded-full bg-accent-terracotta text-on-primary font-label-md text-label-md shadow-[0_4px_16px_rgba(174,96,71,0.22)] hover:bg-accent-terracotta-deep hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300"
              to="/"
            >
              <Icon name="arrow_forward" className="text-[20px] transition-transform duration-300 group-hover:-translate-x-1" />
              <span>بازگشت به صفحه اصلی</span>
            </Link>
            <Link
              className="group inline-flex items-center justify-center gap-space-xs px-8 py-3.5 rounded-full bg-surface-cream text-text-espresso font-label-md text-label-md shadow-[0_2px_10px_rgba(56,37,30,0.05)] hover:bg-surface-sand hover:-translate-y-0.5 active:translate-y-0 transition-all duration-300"
              to="/shop"
            >
              <Icon name="shopping_bag" className="text-[20px] text-accent-terracotta group-hover:scale-110 transition-transform duration-300" />
              <span>مشاهده فروشگاه</span>
            </Link>
          </div>
          <div className="flex items-center justify-center gap-space-xs pt-6 text-text-cocoa font-body-sm text-body-sm">
            <Icon name="help_center" className="text-[16px] text-accent-caramel shrink-0" />
            <span>
              اگر فکر می‌کنی خطایی پیش اومده، با{' '}
              <Link className="text-accent-terracotta underline underline-offset-4 hover:text-accent-terracotta-deep transition-colors font-medium" to="/contact">
                تیم پشتیبانی
              </Link>{' '}
              در ارتباط باش.
            </span>
          </div>
        </div>
      </section>
    </main>
  )
}
