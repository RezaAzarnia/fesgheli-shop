import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { Header } from './Header'
import { Footer } from './Footer'

/**
 * Storefront shell: the ui/index Header and Footer around every regular page.
 *
 * The header is `position: fixed` (as in ui/index). Every page except the homepage gets a
 * spacer equal to the live header height (--header-h, kept current by Header); the homepage
 * keeps its original `pt-28` offset from ui/index exactly as exported.
 */
export function StoreLayout() {
  const { pathname, hash } = useLocation()
  const isHome = pathname === '/'

  useEffect(() => {
    if (hash) {
      const el = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (el) {
        const offset = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 0
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset - 8, behavior: 'smooth' })
        return
      }
    }
    window.scrollTo({ top: 0 })
  }, [pathname, hash])

  return (
    <>
      <Header />
      {!isHome && <div aria-hidden style={{ height: 'var(--header-h, 105px)' }} />}
      <Outlet />
      <Footer />
    </>
  )
}
