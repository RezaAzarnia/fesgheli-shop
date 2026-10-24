import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../common/Icon'
import { useShop } from '../../context/shop'
import { useAccount } from '../../context/account'
import { useTheme } from '../../context/theme'
import { cx, toFa } from '../../lib/format'

type NavItem = { label: string; to: string; isActive: (path: string, params: URLSearchParams) => boolean }

const NAV: NavItem[] = [
  { label: 'صفحه اصلی', to: '/', isActive: (p) => p === '/' },
  {
    label: 'فروشگاه',
    to: '/shop',
    isActive: (p, q) => (p === '/shop' && q.get('discount') !== '1') || p.startsWith('/product/') || p === '/search',
  },
  { label: 'دسته‌بندی‌ها', to: '/#categories', isActive: (p) => p.startsWith('/category/') && p !== '/category/newborn' },
  { label: 'کالکشن نوزادی', to: '/category/newborn', isActive: (p) => p === '/category/newborn' },
  { label: 'تخفیف‌های ویژه', to: '/shop?discount=1', isActive: (p, q) => p === '/shop' && q.get('discount') === '1' },
  { label: 'درباره ما', to: '/about', isActive: (p) => p === '/about' },
  { label: 'تماس با ما', to: '/contact', isActive: (p) => p === '/contact' },
]

const PILL_ACTIVE = 'px-4 py-1.5 rounded-full bg-accent-terracotta text-white font-label-md text-label-md font-bold shadow-sm transition-all'
const PILL_IDLE = 'px-4 py-1.5 rounded-full text-text-roasted hover:text-text-espresso hover:bg-surface-container font-label-md text-label-md transition-all'

/**
 * Global storefront header — reproduced from ui/index/code.html (the only authoritative
 * source for the header). Fixed to the top; StoreLayout reserves its height.
 */
export function Header() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { totals, wishlist } = useShop()
  const { loggedIn } = useAccount()
  const { theme, toggleTheme } = useTheme()
  const [query, setQuery] = useState(() => (pathname === '/search' ? (params.get('q') ?? '') : ''))
  const [menuOpen, setMenuOpen] = useState(false)
  const headerRef = useRef<HTMLElement>(null)

  // Keep --header-h in sync so the layout spacer always matches the real header height.
  useEffect(() => {
    const el = headerRef.current
    if (!el) return
    const update = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // On navigation: close the mobile menu and mirror ?q= into the search box.
  const locationKey = pathname + '?' + params.toString()
  const [lastKey, setLastKey] = useState(locationKey)
  if (lastKey !== locationKey) {
    setLastKey(locationKey)
    setMenuOpen(false)
    if (pathname === '/search') setQuery(params.get('q') ?? '')
  }

  const onSearch = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    navigate(q ? `/search?q=${encodeURIComponent(q)}` : '/shop')
  }

  const searchForm = (
    <form className="relative w-full" role="search" onSubmit={onSearch}>
      <Icon name="search" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-text-cocoa text-[20px] pointer-events-none" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="جستجو"
        className="w-full bg-surface-container-low hover:bg-surface-container focus:bg-surface-card pl-4 pr-11 py-2 rounded-full border border-border-warm text-sm text-text-espresso placeholder-text-cocoa focus:outline-none focus:ring-1 focus:ring-accent-terracotta transition-all"
        placeholder="جستجوی پیراهن، رامپر، سرهمی نخی..."
      />
    </form>
  )

  const navLinks = (vertical: boolean) =>
    NAV.map((item) => {
      const active = item.isActive(pathname, params)
      return (
        <Link key={item.label} to={item.to} className={cx(active ? PILL_ACTIVE : PILL_IDLE, vertical && 'text-center')} aria-current={active ? 'page' : undefined}>
          {item.label}
        </Link>
      )
    })

  return (
    <header ref={headerRef} className="fixed top-0 w-full z-50 shadow-sm">
      <div className="bg-primary text-on-primary py-1 px-4 text-xs font-medium text-center flex items-center justify-center gap-2">
        <Icon name="local_shipping" className="text-[16px]" />
        <span>ارسال رایگان برای خریدهای بالای ۸۰۰ هزار تومان • ضمانت ۷ روزه بازگشت کالا</span>
      </div>
      <div className="bg-surface-ivory/95 backdrop-blur-md border-b border-border-warm">
        <div className="max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop">
          <div className="h-16 md:h-20 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="xl:hidden p-2 text-text-espresso hover:text-accent-terracotta focus:outline-none"
                aria-label="منو"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((o) => !o)}
              >
                <Icon name={menuOpen ? 'close' : 'menu'} className="text-[24px]" />
              </button>
              <div className="flex items-center gap-2 md:gap-3">
                <Link to="/" className="flex items-center gap-2 group">
                  <div className="w-10 h-10 rounded-full bg-accent-terracotta text-on-primary flex items-center justify-center font-bold shadow-sm">
                    <Icon name="child_care" className="text-[22px]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-headline-md text-[20px] md:text-[22px] font-bold text-text-espresso leading-tight group-hover:text-accent-terracotta transition-colors">
                      فسقلی
                    </span>
                    <span className="font-caption text-caption text-text-cocoa -mt-0.5">پوشاک لطیف نوزاد و کودک</span>
                  </div>
                </Link>
              </div>
            </div>
            {/* Below `sm` the ui/index bar has no room for the search box (the export
                pushes the icons off-screen), so on phones it moves into the menu overlay. */}
            <div className="hidden sm:block flex-1 min-w-0 max-w-xl mx-2 md:mx-6">{searchForm}</div>
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                id="theme-toggle-btn"
                data-testid="theme-toggle"
                type="button"
                onClick={toggleTheme}
                className="p-2 text-text-espresso hover:text-accent-terracotta hover:bg-surface-container rounded-full transition-all duration-200 flex items-center justify-center cursor-pointer"
                aria-label={theme === 'dark' ? 'تغییر به حالت روز' : 'تغییر به حالت شب'}
                title={theme === 'dark' ? 'حالت روز' : 'حالت شب'}
              >
                <Icon name={theme === 'dark' ? 'light_mode' : 'dark_mode'} className="text-[22px]" />
              </button>
              <Link
                to={loggedIn ? '/account' : '/auth/login'}
                className="p-2 text-text-espresso hover:text-accent-terracotta transition-colors flex items-center justify-center"
                title="حساب کاربری"
              >
                <Icon name="person" className="text-[24px]" />
              </Link>
              <Link to="/wishlist" className="relative p-2 text-text-espresso hover:text-accent-terracotta transition-colors flex items-center justify-center" title="علاقه‌مندی‌ها">
                <Icon name="favorite" className="text-[24px]" />
                {wishlist.length > 0 && (
                  <span className="absolute top-1 left-1 bg-accent-terracotta text-white font-caption text-[11px] w-4 h-4 rounded-full flex items-center justify-center font-bold shadow-sm">
                    {toFa(wishlist.length)}
                  </span>
                )}
              </Link>
              <Link to="/cart" className="relative p-2 text-text-espresso hover:text-accent-terracotta transition-colors flex items-center justify-center" title="سبد خرید">
                <Icon name="shopping_bag" className="text-[24px]" />
                {totals.count > 0 && (
                  <span className="absolute top-1 left-1 bg-accent-terracotta text-white font-caption text-[11px] w-4 h-4 rounded-full flex items-center justify-center font-bold shadow-sm">
                    {toFa(totals.count)}
                  </span>
                )}
              </Link>
            </div>
          </div>
          <div className="hidden xl:flex items-center justify-center gap-1 py-2 border-t border-border-warm/60">
            <nav className="flex items-center gap-1">{navLinks(false)}</nav>
          </div>
        </div>
      </div>
      {menuOpen && (
        <div className="xl:hidden absolute inset-x-0 top-full bg-surface-ivory/95 backdrop-blur-md border-b border-border-warm shadow-sm">
          <div className="sm:hidden px-margin pt-3">{searchForm}</div>
          <nav className="max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop py-2 flex flex-col gap-1">{navLinks(true)}</nav>
        </div>
      )}
    </header>
  )
}
