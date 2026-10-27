import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Icon } from '../common/Icon'
import { useShop } from '../../context/shop'
import { useAccount } from '../../context/account'
import { ThemeSelector } from './ThemeSelector'
import { cx, toFa } from '../../lib/format'

type NavItem = { label: string; to: string; isActive: (path: string, params: URLSearchParams) => boolean }

const NAV: NavItem[] = [
  { label: 'صفحه اصلی', to: '/', isActive: (p) => p === '/' },
  {
    label: 'فروشگاه',
    to: '/shop',
    isActive: (p, q) => (p === '/shop' && q.get('discount') !== '1') || p.startsWith('/product/') || p === '/search',
  },
  { label: 'دسته‌بندی‌ها', to: '/categories', isActive: (p) => p === '/categories' || (p.startsWith('/category/') && p !== '/category/newborn') },
  { label: 'کالکشن نوزادی', to: '/category/newborn', isActive: (p) => p === '/category/newborn' },
  { label: 'تخفیف‌های ویژه', to: '/shop?discount=1', isActive: (p, q) => p === '/shop' && q.get('discount') === '1' },
  { label: 'درباره ما', to: '/about', isActive: (p) => p === '/about' },
  { label: 'تماس با ما', to: '/contact', isActive: (p) => p === '/contact' },
]

const PILL_ACTIVE = 'px-4 py-1.5 rounded-full bg-accent-terracotta text-white font-label-md text-label-md font-bold shadow-sm transition-all'
const PILL_IDLE = 'px-4 py-1.5 rounded-full text-text-roasted hover:text-text-espresso hover:bg-surface-container font-label-md text-label-md transition-all'

/**
 * Smart storefront header:
 * - At top: full original layout & announcement banner.
 * - On scroll down: gradually compact with translucent glassmorphic blur and subtle shadow; hides on continued downward scroll.
 * - On scroll up: reveals compact glass header.
 * - Mobile: sleek RTL layout (Hamburger on Right, Logo Centered, Search/Cart on Left) + Right sliding navigation drawer.
 */
export function Header() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { totals, wishlist } = useShop()
  const { loggedIn } = useAccount()
  const [query, setQuery] = useState(() => (pathname === '/search' ? (params.get('q') ?? '') : ''))
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [isCompact, setIsCompact] = useState(false)
  const [isRetracted, setIsRetracted] = useState(false)
  const [isMobileHidden, setIsMobileHidden] = useState(false)
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  const headerRef = useRef<HTMLElement>(null)
  const lastScrollYRef = useRef(0)
  const tickingRef = useRef(false)

  // Track prefers-reduced-motion changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  // Keep --header-h updated with the uncompacted / base header height so page spacer doesn't cause layout shift
  useEffect(() => {
    const el = headerRef.current
    if (!el) return
    const update = () => {
      if (window.scrollY <= 20) {
        document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`)
      }
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // On navigation: close mobile menu and search, and mirror ?q=
  const locationKey = pathname + '?' + params.toString()
  const [lastKey, setLastKey] = useState(locationKey)
  if (lastKey !== locationKey) {
    setLastKey(locationKey)
    setMenuOpen(false)
    setSearchOpen(false)
    if (pathname === '/search') setQuery(params.get('q') ?? '')
  }

  // Smart Header scroll effect: desktop header retracts behind sticky nav, mobile smoothly hides/reveals
  useEffect(() => {
    const onScroll = () => {
      if (tickingRef.current) return
      tickingRef.current = true

      requestAnimationFrame(() => {
        const currentScrollY = window.scrollY
        const lastScrollY = lastScrollYRef.current
        const diff = currentScrollY - lastScrollY

        if (currentScrollY <= 25) {
          setIsCompact(false)
          setIsRetracted(false)
          setIsMobileHidden(false)
        } else {
          setIsCompact(true)

          if (!menuOpen && !searchOpen && !prefersReducedMotion) {
            if (diff > 6 && currentScrollY > 100) {
              setIsRetracted(true)
              setIsMobileHidden(true)
            } else if (diff < -6) {
              setIsRetracted(false)
              setIsMobileHidden(false)
            }
          } else {
            setIsRetracted(false)
            setIsMobileHidden(false)
          }
        }

        lastScrollYRef.current = currentScrollY
        tickingRef.current = false
      })
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [menuOpen, searchOpen, prefersReducedMotion])

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (menuOpen) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prev
      }
    }
  }, [menuOpen])

  // Close drawer/search on Escape key
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const onSearch = (e: FormEvent) => {
    e.preventDefault()
    const q = query.trim()
    setSearchOpen(false)
    setMenuOpen(false)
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
        <Link
          key={item.label}
          to={item.to}
          onClick={() => setMenuOpen(false)}
          className={cx(
            active ? PILL_ACTIVE : PILL_IDLE,
            vertical && 'flex items-center justify-between px-4 py-2.5 rounded-xl text-right',
          )}
          aria-current={active ? 'page' : undefined}
        >
          <span>{item.label}</span>
          {vertical && <Icon name="chevron_left" className={cx('text-[16px]', active ? 'text-white' : 'text-text-muted')} />}
        </Link>
      )
    })

  return (
    <header
      ref={headerRef}
      className="fixed top-0 inset-x-0 w-full z-50"
    >
      {/* 1. TOP ANNOUNCEMENT BAR (Smoothly collapses when scrolling down) */}
      <div
        className={cx(
          'bg-primary text-on-primary text-xs font-medium text-center flex items-center justify-center gap-2 overflow-hidden transition-all',
          prefersReducedMotion ? 'duration-0' : 'duration-300',
          isCompact || isRetracted ? 'max-h-0 py-0 opacity-0 pointer-events-none' : 'max-h-10 py-1.5 px-4 opacity-100',
        )}
      >
        <Icon name="local_shipping" className="text-[16px]" />
        <span>ارسال رایگان برای خریدهای بالای ۸۰۰ هزار تومان • ضمانت ۷ روزه بازگشت کالا</span>
      </div>

      {/* 2. MAIN HEADER BAR (retracts behind sticky navigation on desktop downscroll; slides on mobile) */}
      <div
        className={cx(
          'transition-all duration-300 border-b border-border-warm/70',
          isCompact ? 'bg-surface-ivory/85 backdrop-blur-md shadow-xs' : 'bg-surface-ivory/95 backdrop-blur-md',
          isMobileHidden && !menuOpen && !searchOpen ? 'max-xl:-translate-y-full max-xl:opacity-0' : 'max-xl:translate-y-0 max-xl:opacity-100',
          isRetracted
            ? 'xl:max-h-0 xl:opacity-0 xl:-translate-y-6 xl:pointer-events-none xl:border-b-0 overflow-hidden py-0'
            : 'xl:max-h-24 xl:opacity-100 xl:translate-y-0',
        )}
      >
        <div className="max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop">
          <div className="relative flex items-center justify-between h-14 md:h-16 xl:h-20 transition-all duration-300">
            {/* 1. RIGHT (RTL start): Hamburger button on mobile, Logo on desktop */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="xl:hidden p-2 -mr-1.5 rounded-full text-text-espresso hover:text-accent-terracotta hover:bg-surface-container focus:outline-none transition-colors"
                aria-label="منو"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <Icon name="menu" className="text-[24px]" />
              </button>

              {/* Logo: On mobile it is centered via absolute positioning; on desktop it flows statically at the right */}
              <Link
                to="/"
                className="flex items-center gap-2 group max-xl:absolute max-xl:left-1/2 max-xl:-translate-x-1/2"
              >
                <div className="w-8 h-8 md:w-9 md:h-9 xl:w-10 xl:h-10 rounded-full bg-accent-terracotta text-on-primary flex items-center justify-center font-bold shadow-sm">
                  <Icon name="child_care" className="text-[20px] xl:text-[22px]" />
                </div>
                <div className="flex flex-col items-center xl:items-start">
                  <span className="font-headline-md text-[18px] md:text-[20px] xl:text-[22px] font-bold text-text-espresso leading-tight group-hover:text-accent-terracotta transition-colors">
                    فسقلی
                  </span>
                  <span className="hidden sm:inline font-caption text-[10px] xl:text-caption text-text-cocoa -mt-0.5">
                    پوشاک لطیف نوزاد و کودک
                  </span>
                </div>
              </Link>
            </div>

            {/* 2. CENTER: Desktop Search Bar (xl+) */}
            <div className="hidden xl:block flex-1 min-w-0 max-w-xl mx-6">
              {searchForm}
            </div>

            {/* 3. LEFT (RTL end): Action icons */}
            <div className="flex items-center gap-1 sm:gap-1.5 xl:gap-2">
              {/* Mobile Search Toggle */}
              <button
                type="button"
                onClick={() => setSearchOpen((o) => !o)}
                className="xl:hidden p-2 rounded-full text-text-espresso hover:text-accent-terracotta hover:bg-surface-container transition-colors"
                aria-label="جستجو"
                aria-expanded={searchOpen}
              >
                <Icon name={searchOpen ? 'close' : 'search'} className="text-[22px]" />
              </button>

              <ThemeSelector compact />

              {/* Desktop Account & Wishlist */}
              <Link
                to={loggedIn ? '/account' : '/auth/login'}
                className="hidden xl:flex p-2 text-text-espresso hover:text-accent-terracotta hover:bg-surface-container rounded-full transition-colors items-center justify-center"
                title="حساب کاربری"
              >
                <Icon name="person" className="text-[24px]" />
              </Link>
              <Link
                to="/wishlist"
                className="hidden xl:flex relative p-2 text-text-espresso hover:text-accent-terracotta hover:bg-surface-container rounded-full transition-colors items-center justify-center"
                title="علاقه‌مندی‌ها"
              >
                <Icon name="favorite" className="text-[24px]" />
                {wishlist.length > 0 && (
                  <span className="absolute top-1 left-1 bg-accent-terracotta text-white font-caption text-[11px] w-4 h-4 rounded-full flex items-center justify-center font-bold shadow-sm">
                    {toFa(wishlist.length)}
                  </span>
                )}
              </Link>

              {/* Cart (Desktop and Mobile) */}
              <Link
                to="/cart"
                className="relative p-2 rounded-full text-text-espresso hover:text-accent-terracotta hover:bg-surface-container transition-colors flex items-center justify-center"
                title="سبد خرید"
              >
                <Icon name="shopping_bag" className="text-[22px] xl:text-[24px]" />
                {totals.count > 0 && (
                  <span className="absolute top-1 left-1 bg-accent-terracotta text-white font-caption text-[11px] w-4 h-4 rounded-full flex items-center justify-center font-bold shadow-sm">
                    {toFa(totals.count)}
                  </span>
                )}
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 3. STICKY DESKTOP NAVIGATION BAR WITH RICH GLASSMORPHISM */}
      <div
        className={cx(
          'hidden xl:block transition-all duration-300 border-b border-border-warm/70',
          isCompact || isRetracted
            ? 'bg-surface-ivory/85 backdrop-blur-md shadow-boutique-sm py-2.5'
            : 'bg-surface-ivory/95 border-t border-border-warm/60 py-2',
        )}
      >
        <div className="max-w-[80rem] mx-auto px-margin md:px-margin-tablet lg:px-margin-desktop flex items-center justify-between">
          {/* Mini brand when retracted */}
          {isRetracted ? (
            <div className="flex items-center gap-2 w-36 transition-all duration-300">
              <Link to="/" className="flex items-center gap-2 group">
                <div className="w-8 h-8 rounded-full bg-accent-terracotta text-white flex items-center justify-center font-bold shadow-xs">
                  <Icon name="child_care" className="text-[18px]" />
                </div>
                <span className="font-headline-md text-base font-bold text-text-espresso group-hover:text-accent-terracotta transition-colors">
                  فسقلی
                </span>
              </Link>
            </div>
          ) : (
            <div className="w-0 overflow-hidden" aria-hidden="true" />
          )}

          {/* Center Navigation links */}
          <nav className="flex items-center gap-1 mx-auto">{navLinks(false)}</nav>

          {/* Mini actions when retracted */}
          {isRetracted ? (
            <div className="flex items-center gap-1.5 w-36 justify-end transition-all duration-300">
              <ThemeSelector compact />
              <Link
                to="/wishlist"
                className="relative p-1.5 text-text-espresso hover:text-accent-terracotta rounded-full transition-colors"
                title="علاقه‌مندی‌ها (شناور)"
              >
                <Icon name="favorite" className="text-[20px]" />
                {wishlist.length > 0 && (
                  <span className="absolute top-0.5 left-0.5 bg-accent-terracotta text-white text-[10px] w-3.5 h-3.5 rounded-full flex items-center justify-center font-bold">
                    {toFa(wishlist.length)}
                  </span>
                )}
              </Link>
              <Link
                to="/cart"
                className="relative p-1.5 text-text-espresso hover:text-accent-terracotta rounded-full transition-colors"
                title="سبد خرید (شناور)"
              >
                <Icon name="shopping_bag" className="text-[20px]" />
                {totals.count > 0 && (
                  <span className="absolute top-0.5 left-0.5 bg-accent-terracotta text-white text-[10px] w-3.5 h-3.5 rounded-full flex items-center justify-center font-bold">
                    {toFa(totals.count)}
                  </span>
                )}
              </Link>
            </div>
          ) : (
            <div className="w-0 overflow-hidden" aria-hidden="true" />
          )}
        </div>
      </div>

      {/* 3. MOBILE QUICK SEARCH EXPANDABLE BAR */}
      {searchOpen && (
        <div className="xl:hidden bg-surface-ivory/95 backdrop-blur-md border-b border-border-warm px-margin py-3 shadow-md animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="max-w-md mx-auto">{searchForm}</div>
        </div>
      )}

      {/* 4. REDESIGNED RIGHT-SIDE SLIDING MOBILE NAVIGATION DRAWER */}
      {menuOpen && (
        <div
          className="xl:hidden fixed inset-0 z-50"
          role="dialog"
          aria-modal="true"
          aria-label="منوی ناوبری فروشگاه"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-300"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />

          {/* Drawer Sliding from the RIGHT */}
          <aside
            className={cx(
              'absolute top-0 right-0 bottom-0 w-[85vw] max-w-[340px] bg-surface-ivory border-l border-border-warm shadow-2xl flex flex-col z-10 transition-transform ease-out',
              prefersReducedMotion ? 'duration-0' : 'duration-300',
              'translate-x-0',
            )}
          >
            {/* Drawer Header */}
            <div className="flex items-center justify-between p-4 border-b border-border-warm/70">
              <Link to="/" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-accent-terracotta text-on-primary flex items-center justify-center font-bold shadow-sm">
                  <Icon name="child_care" className="text-[20px]" />
                </div>
                <div className="flex flex-col">
                  <span className="font-headline-md text-lg font-bold text-text-espresso leading-tight">فسقلی</span>
                  <span className="font-caption text-caption text-text-cocoa">پوشاک لطیف نوزاد و کودک</span>
                </div>
              </Link>
              <button
                type="button"
                aria-label="بستن منو"
                onClick={() => setMenuOpen(false)}
                className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-sand text-text-espresso flex items-center justify-center transition-colors"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            </div>

            {/* In-drawer Search Form */}
            <div className="p-4 border-b border-border-warm/60 bg-surface-card/40">{searchForm}</div>

            {/* In-drawer Theme Selector */}
            <div className="px-4 py-3 border-b border-border-warm/70 flex items-center justify-between bg-surface-container/30">
              <span className="text-xs font-semibold text-text-espresso">پوسته ظاهری:</span>
              <ThemeSelector showLabelsOnMobile />
            </div>

            {/* Navigation Links */}
            <nav className="flex-1 overflow-y-auto p-4 space-y-1" aria-label="ناوبری اصلی">{navLinks(true)}</nav>

            {/* Drawer Footer Quick Actions */}
            <div className="p-4 border-t border-border-warm/70 bg-surface-container/40 grid grid-cols-3 gap-2 text-center text-xs">
              <Link
                to={loggedIn ? '/account' : '/auth/login'}
                onClick={() => setMenuOpen(false)}
                className="flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-surface-ivory text-text-espresso transition-colors"
              >
                <Icon name="person" className="text-[20px] text-text-cocoa" />
                <span className="font-medium">{loggedIn ? 'حساب من' : 'ورود'}</span>
              </Link>
              <Link
                to="/wishlist"
                onClick={() => setMenuOpen(false)}
                className="relative flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-surface-ivory text-text-espresso transition-colors"
              >
                <Icon name="favorite" className="text-[20px] text-text-cocoa" />
                <span className="font-medium">علاقه‌مندی</span>
                {wishlist.length > 0 && (
                  <span className="absolute top-1 left-2 bg-accent-terracotta text-white font-caption text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                    {toFa(wishlist.length)}
                  </span>
                )}
              </Link>
              <Link
                to="/cart"
                onClick={() => setMenuOpen(false)}
                className="relative flex flex-col items-center gap-1.5 p-2 rounded-xl hover:bg-surface-ivory text-text-espresso transition-colors"
              >
                <Icon name="shopping_bag" className="text-[20px] text-text-cocoa" />
                <span className="font-medium">سبد خرید</span>
                {totals.count > 0 && (
                  <span className="absolute top-1 left-2 bg-accent-terracotta text-white font-caption text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                    {toFa(totals.count)}
                  </span>
                )}
              </Link>
            </div>
          </aside>
        </div>
      )}
    </header>
  )
}

