import { Link, Outlet, useLocation } from 'react-router'
import { useMine } from '../../context/account'
import { ServerAway } from '../common/ServerAway'
import { AccountSidebar } from './AccountSidebar'

const CRUMBS: [RegExp, string][] = [
  [/^\/account\/orders\/.+/, 'جزئیات سفارش'],
  [/^\/account\/orders\/?$/, 'سفارش‌های من'],
  [/^\/account\/addresses/, 'آدرس‌های من'],
  [/^\/account\/personal-info/, 'اطلاعات شخصی'],
  [/^\/account\/?$/, 'نمای کلی حساب'],
]

/**
 * Account shell shared by ui/_12, _15, _10, _9 and _4: breadcrumb, 2-column grid and the
 * approved AccountSidebar. Its pages are shown only when the data of the customer is there.
 */
export function AccountLayout() {
  const { mine, mineFailed, loadMine } = useMine()
  const { pathname } = useLocation()

  const crumb = CRUMBS.find(([re]) => re.test(pathname))?.[1] ?? 'نمای کلی حساب'

  return (
    <main className="theme-account tw-forms w-full pt-2 pb-14 min-h-[calc(100vh-20rem)]">
      <div className="max-w-[80rem] mx-auto px-5 lg:px-10">
        <nav aria-label="مسیر پیمایش" className="mb-6 flex items-center gap-2 text-xs text-text-cocoa">
          <Link className="hover:text-accent-terracotta transition-colors flex items-center gap-1.5" to="/">
            <svg className="w-3.5 h-3.5 stroke-current fill-none stroke-2" viewBox="0 0 24 24">
              <path
                d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              ></path>
            </svg>
            صفحه اصلی
          </Link>
          <span className="text-border-warm">/</span>
          {pathname === '/account' ? (
            <span className="text-text-cocoa">حساب کاربری</span>
          ) : (
            <Link className="text-text-cocoa hover:text-accent-terracotta transition-colors" to="/account">
              حساب کاربری
            </Link>
          )}
          <span className="text-border-warm">/</span>
          <span className="text-accent-terracotta font-semibold">{crumb}</span>
        </nav>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          <AccountSidebar />
          <div className="lg:col-span-8 xl:col-span-8.5 flex flex-col gap-6 min-w-0">
            {mine ? <Outlet context={mine} /> : mineFailed ? <ServerAway retry={() => void loadMine()} /> : <div className="min-h-[420px] rounded-[20px] bg-surface-sand/60 animate-pulse" aria-busy="true" />}
          </div>
        </div>
      </div>
    </main>
  )
}
