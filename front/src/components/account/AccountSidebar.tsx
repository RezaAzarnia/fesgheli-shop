import { useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Modal } from '../common/Modal'
import { useAccount } from '../../context/account'
import { useShop } from '../../context/shop'
import { useToast } from '../../context/toast'
import { fullName, initials } from '../../lib/account'
import { formatPhone, toFa } from '../../lib/format'
import { explain } from '../../lib/server'

const ICONS: Record<string, ReactNode> = {
  overview: (
    <>
      <rect height="7" rx="1.5" strokeLinecap="round" strokeLinejoin="round" width="7" x="3" y="3"></rect>
      <rect height="7" rx="1.5" strokeLinecap="round" strokeLinejoin="round" width="7" x="14" y="3"></rect>
      <rect height="7" rx="1.5" strokeLinecap="round" strokeLinejoin="round" width="7" x="14" y="14"></rect>
      <rect height="7" rx="1.5" strokeLinecap="round" strokeLinejoin="round" width="7" x="3" y="14"></rect>
    </>
  ),
  orders: <path d="M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" strokeLinecap="round" strokeLinejoin="round"></path>,
  wishlist: (
    <path
      d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
      strokeLinecap="round"
      strokeLinejoin="round"
    ></path>
  ),
  addresses: (
    <>
      <path d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round"></path>
      <path d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" strokeLinecap="round" strokeLinejoin="round"></path>
    </>
  ),
  personal: (
    <path
      d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
      strokeLinecap="round"
      strokeLinejoin="round"
    ></path>
  ),
}

const LOGOUT_PATH =
  'M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9'
const BADGE_CHECK =
  'M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296 1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296 3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043 3.296A3.745 3.745 0 0121 12z'

type Item = { key: string; label: string; to: string; active: boolean; badge?: ReactNode; activeBadge?: string }

/**
 * Shared account navigation used by every account page (ui/_12, _15, _10, _9, _4).
 * The wishlist entry links to the standalone /wishlist page.
 */
export function AccountSidebar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { profile, mine, logout } = useAccount()
  const { showToast } = useToast()
  const orderCount = toFa(mine?.orderCount ?? 0), addressCount = toFa(mine?.addresses.length ?? 0)
  const { wishlist } = useShop()
  const [logoutOpen, setLogoutOpen] = useState(false)

  const items: Item[] = [
    { key: 'overview', label: 'نمای کلی حساب', to: '/account', active: pathname === '/account' },
    {
      key: 'orders',
      label: 'سفارش‌های من',
      to: '/account/orders',
      active: pathname.startsWith('/account/orders'),
      badge: (
        <span className="px-2 py-0.5 rounded-full bg-surface-sand text-text-cocoa text-[11px] font-semibold border border-border-warm/40 group-hover:border-accent-terracotta/40">
          {orderCount}
        </span>
      ),
      activeBadge: orderCount,
    },
    {
      key: 'wishlist',
      label: 'علاقه‌مندی‌ها',
      to: '/wishlist',
      active: false,
      badge: (
        <span className="px-2 py-0.5 rounded-full bg-badge-discount-bg text-badge-discount text-[11px] font-semibold border border-badge-discount/20">{toFa(wishlist.length)}</span>
      ),
    },
    {
      key: 'addresses',
      label: 'آدرس‌های من',
      to: '/account/addresses',
      active: pathname === '/account/addresses',
      badge: <span className="text-[11px] text-text-cocoa">{addressCount} نشانی</span>,
      activeBadge: `${addressCount} نشانی`,
    },
    {
      key: 'personal',
      label: 'اطلاعات شخصی',
      to: '/account/personal-info',
      active: pathname === '/account/personal-info',
      badge: (
        <svg className="w-3.5 h-3.5 text-text-cocoa/50 group-hover:text-accent-terracotta transition-colors stroke-current fill-none stroke-2" viewBox="0 0 24 24">
          <path d="M15.75 19.5L8.25 12l7.5-7.5" strokeLinecap="round" strokeLinejoin="round"></path>
        </svg>
      ),
    },
  ]

  const confirmLogout = async () => {
    setLogoutOpen(false)
    try { await logout() } catch (e) { return showToast(explain(e)) }
    navigate('/auth/login', { replace: true })
  }

  return (
    <aside className="lg:col-span-4 xl:col-span-3.5 flex flex-col gap-3 sm:gap-4 lg:sticky lg:top-40">
      <div className="bg-surface-ivory rounded-[20px] p-3.5 sm:p-5 border border-border-warm shadow-boutique flex flex-row lg:flex-col items-center text-right lg:text-center gap-3 sm:gap-4 relative overflow-hidden">
        <div className="w-12 h-12 lg:w-16 lg:h-16 rounded-full bg-gradient-to-b from-surface-cream to-border-warm/50 p-1 shrink-0 shadow-sm">
          <div className="w-full h-full rounded-full bg-surface-ivory flex items-center justify-center text-accent-terracotta-deep font-bold text-base lg:text-lg select-none border border-border-warm">
            {initials(profile)}
          </div>
        </div>
        <div className="flex flex-col items-start lg:items-center">
          <h2 className="text-sm font-bold text-text-espresso mb-0.5">
            {fullName(profile) || 'مشتری فسقلی'}
          </h2>
          <span className="text-xs text-text-cocoa font-mono dir-ltr mb-1.5 lg:mb-3">{formatPhone(profile.phone)}</span>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 lg:px-3 lg:py-1 rounded-full bg-surface-cream text-accent-terracotta text-[10px] lg:text-[11px] font-medium border border-border-warm/70">
            <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path d={BADGE_CHECK} strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            عضو فسقلی
          </div>
        </div>
      </div>

      <nav className="bg-surface-ivory rounded-[20px] p-2.5 border border-border-warm shadow-boutique flex flex-col gap-1" aria-label="حساب کاربری">
        {items.map((item) =>
          item.active ? (
            <Link
              key={item.key}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-accent-terracotta text-white font-semibold text-xs shadow-boutique-sm transition-all"
              to={item.to}
              aria-current="page"
            >
              <div className="flex items-center gap-2.5">
                <svg className="w-4 h-4 stroke-current fill-none stroke-[1.8]" viewBox="0 0 24 24">
                  {ICONS[item.key]}
                </svg>
                <span>{item.label}</span>
              </div>
              {item.activeBadge ? (
                <div className="flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-white text-[11px] font-semibold">{item.activeBadge}</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                </div>
              ) : (
                <span className="w-2 h-2 rounded-full bg-white"></span>
              )}
            </Link>
          ) : (
            <Link
              key={item.key}
              className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-text-espresso hover:bg-surface-sand/70 font-medium text-xs transition-colors group"
              to={item.to}
            >
              <div className="flex items-center gap-2.5">
                <svg className="w-4 h-4 text-text-cocoa group-hover:text-accent-terracotta transition-colors stroke-current fill-none stroke-[1.8]" viewBox="0 0 24 24">
                  {ICONS[item.key]}
                </svg>
                <span>{item.label}</span>
              </div>
              {item.badge}
            </Link>
          ),
        )}
        <div className="my-1 border-t border-border-warm/50"></div>
        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-text-cocoa hover:text-error hover:bg-red-50/50 font-medium text-xs transition-colors group text-right"
        >
          <div className="flex items-center gap-2.5">
            <svg className="w-4 h-4 text-text-cocoa group-hover:text-error transition-colors stroke-current fill-none stroke-[1.8]" viewBox="0 0 24 24">
              <path d={LOGOUT_PATH} strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
            <span>خروج از حساب</span>
          </div>
        </button>
      </nav>

      <div className="hidden lg:flex bg-surface-cream/50 rounded-[20px] p-4 border border-border-warm/80 text-right flex-col gap-1.5">
        <div className="flex items-center gap-2 text-accent-terracotta font-semibold text-xs">
          <svg className="w-4 h-4 stroke-current fill-none stroke-2 shrink-0" viewBox="0 0 24 24">
            <path
              d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3.784-3.028a17.844 17.844 0 01-2.966.368H6.75A4.5 4.5 0 012.25 13V6.75A4.5 4.5 0 016.75 2.25h10.5A4.5 4.5 0 0121.75 6.75v1.761"
              strokeLinecap="round"
              strokeLinejoin="round"
            ></path>
          </svg>
          <span>مشاوره اختصاصی سایز و انتخاب پوشاک</span>
        </div>
        <p className="text-[11px] text-text-cocoa leading-relaxed">برای تطبیق اندازه سرهمی و کفش با نوزاد عزیزتان، همکاران ما آماده پاسخگویی هستند.</p>
        <Link className="text-[11px] text-accent-terracotta-deep font-bold hover:underline inline-flex items-center gap-1 mt-0.5" to="/contact">
          <span>تماس مستقیم با مشاور فسقلی</span>
          <svg className="w-3 h-3 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
            <path d="M19.5 12h-15m0 0l6.75 6.75M4.5 12l6.75-6.75" strokeLinecap="round" strokeLinejoin="round"></path>
          </svg>
        </Link>
      </div>

      {/* Logout confirmation — ui/_4 */}
      <Modal open={logoutOpen} onClose={() => setLogoutOpen(false)} overlayClassName="theme-account p-4 bg-black/50 backdrop-blur-sm transition-opacity duration-300" label="خروج از حساب کاربری">
        <div className="relative w-full max-w-[400px] bg-surface-ivory rounded-[20px] p-6 sm:p-7 border border-border-warm shadow-boutique text-center overflow-hidden transition-all duration-300 transform scale-100">
          <button
            aria-label="بستن پنجره"
            className="absolute top-4 left-4 w-8 h-8 rounded-full bg-surface-sand/70 hover:bg-surface-cream text-text-cocoa hover:text-text-espresso flex items-center justify-center transition-colors"
            type="button"
            onClick={() => setLogoutOpen(false)}
          >
            <svg className="w-4 h-4 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path d="M6 18L18 6M6 6l12 12" strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
          </button>
          <div className="w-14 h-14 rounded-full bg-accent-terracotta/10 text-accent-terracotta flex items-center justify-center mx-auto mb-4 border border-accent-terracotta/20 shadow-sm">
            <svg className="w-7 h-7 stroke-current fill-none stroke-[1.8]" viewBox="0 0 24 24">
              <path d={LOGOUT_PATH} strokeLinecap="round" strokeLinejoin="round"></path>
            </svg>
          </div>
          <h3 className="text-lg font-bold text-text-espresso mb-1.5">خروج از حساب کاربری</h3>
          <p className="text-xs sm:text-sm text-text-espresso/90 leading-relaxed">مطمئنی می‌خوای از حساب کاربری خودت خارج بشی؟</p>
          <p className="text-[11px] text-text-cocoa mt-1 leading-normal">برای دسترسی دوباره به حسابت، باید مجدداً وارد بشی.</p>
          <div className="flex items-center gap-3 mt-6">
            <button
              className="flex-1 py-2.5 px-4 rounded-xl bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-bold shadow-boutique-sm transition-all flex items-center justify-center gap-2 group"
              type="button"
              onClick={() => void confirmLogout()}
            >
              <svg className="w-4 h-4 stroke-current fill-none stroke-2 transition-transform group-hover:-translate-x-0.5" viewBox="0 0 24 24">
                <path d={LOGOUT_PATH} strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
              <span>خروج از حساب</span>
            </button>
            <button
              className="flex-1 py-2.5 px-4 rounded-xl bg-surface-sand/40 hover:bg-surface-cream text-text-espresso border border-border-warm text-xs font-semibold transition-colors"
              type="button"
              onClick={() => setLogoutOpen(false)}
            >
              انصراف
            </button>
          </div>
        </div>
      </Modal>
    </aside>
  )
}
