import { Link } from 'react-router'
import { useAccount } from '../../context/account'
import { useShop } from '../../context/shop'
import { orderStatusLabel, orderTotals } from '../../data/account'
import { getProduct } from '../../data/products'
import { orderDestination } from '../../lib/account'
import { cx, formatPrice, toFa } from '../../lib/format'
import type { OrderItem } from '../../types'

const ARROW = <path d="M19.5 12h-15m0 0l6.75 6.75M4.5 12l6.75-6.75" strokeLinecap="round" strokeLinejoin="round"></path>
const CHEVRON = (
  <span className="w-6 h-6 rounded-full bg-surface-sand/80 flex items-center justify-center text-text-cocoa/50 group-hover:text-accent-terracotta group-hover:bg-surface-cream transition-colors">
    <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2 transition-transform group-hover:-translate-x-0.5" viewBox="0 0 24 24">
      <path d="M15.75 19.5L8.25 12l7.5-7.5" strokeLinecap="round" strokeLinejoin="round"></path>
    </svg>
  </span>
)
const CARD =
  'bg-surface-ivory hover:bg-surface-cream/45 rounded-[20px] p-4 border border-border-warm shadow-boutique-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-accent-terracotta/40 flex flex-col justify-between gap-3 group relative overflow-hidden'

/** Secondary line under an item in the «آخرین سفارش من» preview. */
function previewLine(item: OrderItem) {
  return item.size.startsWith('ابعاد') ? (item.detail ?? item.size) : `سایز: ${item.size}`
}

/** «/account» — ui/_12. */
export function AccountOverviewPage() {
  const { profile, orders, addresses } = useAccount()
  const { wishlist } = useShop()
  const latest = orders[0]
  const processing = orders.filter((o) => o.status === 'processing').length

  return (
    <>
      <section className="bg-surface-ivory rounded-[20px] border border-border-warm shadow-boutique overflow-hidden flex flex-col sm:flex-row items-stretch justify-between relative min-h-[155px]">
        <div className="p-5 sm:p-6 sm:w-[65%] flex flex-col justify-between z-10">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-accent-terracotta"></span>
              <span className="text-[11px] font-semibold text-accent-terracotta tracking-wide">حساب کاربری فسقلی</span>
            </div>
            <h1 className="text-base sm:text-lg font-bold text-text-espresso leading-snug">سلام، {profile.firstName} عزیز! خوش اومدی به فسقلی</h1>
            <p className="text-xs text-text-cocoa leading-relaxed">مدیریت سفارش‌ها، کالکشن‌های دلخواه و نشانی‌های شما در یک نگاه آرام.</p>
          </div>
          <div className="pt-2">
            <Link to="/account/orders" className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-terracotta hover:text-accent-terracotta-deep transition-colors group">
              <span>مشاهده همه سفارش‌ها ({toFa(orders.length)})</span>
              <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2 transition-transform group-hover:-translate-x-1" viewBox="0 0 24 24">
                {ARROW}
              </svg>
            </Link>
          </div>
        </div>
        <div className="relative sm:w-[35%] h-36 sm:h-auto overflow-hidden bg-surface-cream/50">
          <img
            src="/assets/images/account/welcome-banner.jpg"
            alt="پوشاک لطیف نوزاد فسقلی"
            className="w-full h-full object-cover object-center transform transition-transform duration-700 hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-l from-surface-ivory sm:from-surface-ivory via-transparent to-transparent opacity-80 sm:w-16"></div>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Link to="/account/orders" className={CARD}>
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-accent-terracotta/10 text-accent-terracotta flex items-center justify-center border border-accent-terracotta/15 group-hover:bg-accent-terracotta group-hover:text-white transition-colors duration-200 shadow-sm">
              <svg className="w-5 h-5 stroke-current fill-none stroke-[1.8]" viewBox="0 0 24 24">
                <path d="M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </div>
            {CHEVRON}
          </div>
          <div>
            <span className="text-xs font-bold text-text-espresso block mb-1 group-hover:text-accent-terracotta transition-colors">سفارش‌های من</span>
            <div className="flex items-center gap-1.5 text-[11px] text-text-cocoa">
              <span className="font-medium text-text-espresso">{toFa(orders.length)} سفارش فعال</span>
              {processing > 0 && (
                <>
                  <span>•</span>
                  <span className="text-stock-sage font-medium">{toFa(processing)} در حال آماده‌سازی</span>
                </>
              )}
            </div>
          </div>
        </Link>
        <Link to="/wishlist" className={CARD}>
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-badge-discount-bg text-badge-discount flex items-center justify-center border border-badge-discount/15 group-hover:bg-accent-terracotta group-hover:text-white transition-colors duration-200 shadow-sm">
              <svg className="w-5 h-5 stroke-current fill-none stroke-[1.8]" viewBox="0 0 24 24">
                <path
                  d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                ></path>
              </svg>
            </div>
            {CHEVRON}
          </div>
          <div>
            <span className="text-xs font-bold text-text-espresso block mb-1 group-hover:text-accent-terracotta transition-colors">علاقه‌مندی‌ها</span>
            <div className="text-[11px] text-text-cocoa">
              <span className="font-medium text-text-espresso">{toFa(wishlist.length)} کالای ذخیره‌شده و محبوب</span>
            </div>
          </div>
        </Link>
        <Link to="/account/addresses" className={CARD}>
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-surface-sand text-accent-terracotta flex items-center justify-center border border-border-warm group-hover:bg-accent-terracotta group-hover:text-white transition-colors duration-200 shadow-sm">
              <svg className="w-5 h-5 stroke-current fill-none stroke-[1.8]" viewBox="0 0 24 24">
                <path d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                <path d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
            </div>
            {CHEVRON}
          </div>
          <div>
            <span className="text-xs font-bold text-text-espresso block mb-1 group-hover:text-accent-terracotta transition-colors">آدرس‌های من</span>
            <div className="text-[11px] text-text-cocoa">
              <span className="font-medium text-text-espresso">{toFa(addresses.length)} نشانی پستی ثبت‌شده</span>
            </div>
          </div>
        </Link>
      </section>

      {latest && (
        <section className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between px-0.5">
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-4 bg-accent-terracotta rounded-full"></div>
              <h3 className="text-sm font-bold text-text-espresso">آخرین سفارش من</h3>
            </div>
            <Link to="/account/orders" className="text-xs font-semibold text-accent-terracotta hover:text-accent-terracotta-deep flex items-center gap-1 transition-colors group">
              <span>مشاهده همه سفارش‌ها</span>
              <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2 transition-transform group-hover:-translate-x-0.5" viewBox="0 0 24 24">
                {ARROW}
              </svg>
            </Link>
          </div>
          <div className="bg-surface-ivory rounded-[20px] p-5 md:p-6 border border-border-warm shadow-boutique flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-border-warm/60">
              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div>
                  <span className="block text-[11px] text-text-cocoa mb-0.5">کد رهگیری سفارش</span>
                  <span className="text-xs sm:text-sm font-bold text-text-espresso font-mono dir-ltr">{toFa(latest.id)}</span>
                </div>
                <div className="w-px h-6 bg-border-warm hidden sm:block"></div>
                <div>
                  <span className="block text-[11px] text-text-cocoa mb-0.5">تاریخ ثبت</span>
                  <span className="text-xs sm:text-sm font-medium text-text-roasted">{latest.date}</span>
                </div>
              </div>
              {latest.status === 'processing' ? (
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-stock-sage-bg text-stock-sage text-xs font-semibold border border-stock-sage/20 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-stock-sage animate-pulse"></span>
                  {orderStatusLabel.processing}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-cream text-text-roasted text-xs font-semibold border border-border-warm">{orderStatusLabel[latest.status]}</span>
              )}
            </div>
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-text-cocoa font-medium">اقلام سفارش ({toFa(latest.items.length)} قلم کالا):</span>
                <span className="text-[11px] text-text-cocoa flex items-center gap-1.5 bg-surface-cream/50 px-2.5 py-1 rounded-full border border-border-warm/50">
                  <svg className="w-3.5 h-3.5 text-stock-sage stroke-current fill-none stroke-2 shrink-0" viewBox="0 0 24 24">
                    <path d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                    <path d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" strokeLinecap="round" strokeLinejoin="round"></path>
                  </svg>
                  <span>مقصد: {orderDestination(latest)}</span>
                </span>
              </div>
              <div className={cx('grid grid-cols-1 gap-3', latest.items.length >= 3 ? 'sm:grid-cols-3' : latest.items.length === 2 ? 'sm:grid-cols-2' : '')}>
                {latest.items.slice(0, 3).map((item) => {
                  const p = getProduct(item.slug)
                  return (
                    <Link
                      key={item.slug + item.size}
                      to={`/product/${item.slug}`}
                      className="flex items-center gap-3 p-2.5 rounded-xl bg-surface-cream/45 border border-border-warm/60 hover:bg-surface-cream/70 transition-colors"
                    >
                      <img src={p?.image} alt={p?.name} className="w-[72px] h-[72px] rounded-xl object-cover bg-surface-sand shrink-0 border border-border-warm/80 shadow-boutique-sm" />
                      <div className="flex flex-col min-w-0 justify-center gap-1">
                        <span className="text-xs font-bold text-text-espresso truncate">{p?.name}</span>
                        <span className="text-[11px] text-text-cocoa font-medium">{previewLine(item)}</span>
                        <span className="text-[11px] text-accent-terracotta font-semibold">{formatPrice(item.unitPrice * item.qty)} تومان</span>
                      </div>
                    </Link>
                  )
                })}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-warm/60">
              <div className="flex items-baseline gap-2">
                <span className="text-xs text-text-cocoa font-medium">مبلغ نهایی سفارش:</span>
                <span className="text-base sm:text-lg font-bold text-accent-terracotta font-sans">
                  {formatPrice(orderTotals(latest).total)} <span className="text-xs font-normal text-text-cocoa mr-1">تومان</span>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Link
                  to={`/invoice/${latest.id}`}
                  className="px-3.5 py-2 rounded-full border border-border-warm hover:border-accent-terracotta text-text-cocoa hover:text-accent-terracotta text-xs font-medium transition-colors flex items-center gap-1.5 bg-surface-cream/30"
                >
                  <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
                    <path
                      d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    ></path>
                  </svg>
                  <span>دانلود فاکتور</span>
                </Link>
                <Link
                  to={`/account/orders/${latest.id}`}
                  className="px-5 py-2 rounded-full bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-semibold shadow-boutique-sm transition-all duration-200 flex items-center gap-1.5 group"
                >
                  <span>مشاهده جزئیات سفارش</span>
                  <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2 transition-transform group-hover:-translate-x-1" viewBox="0 0 24 24">
                    {ARROW}
                  </svg>
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  )
}
