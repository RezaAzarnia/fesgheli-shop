import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { usePersistentState } from '../hooks/usePersistentState'
import { useToast } from './toast'
import { api, ApiError, type ProductDto } from '../lib/api'
import { firstToBuy, pictureUrl, prices, toman } from '../lib/catalog'
import { call, explain, type CartDto, type CartLineDto } from '../lib/server'
import { useAccount } from './account'
import { ShopContext, type CartRow, type ShopState } from './shop'

const MAX_QTY = 10
const EMPTY: CartDto = { lines: [], count: 0, grossIrr: '0', discountIrr: '0', totalIrr: '0', ready: false }

const rowOf = (l: CartLineDto): CartRow => ({
  id: l.variantId, slug: l.slug, size: l.sizeLabel, color: l.colorName, qty: l.qty, state: l.state, most: l.most, earlier: l.earlierPriceIrr === null ? undefined : toman(l.earlierPriceIrr),
  product: { slug: l.slug, name: l.name, caption: '', image: pictureUrl(l.picture ?? undefined, 320), ...prices(l), inStock: l.state === 'OK' || l.state === 'FEWER' },
})

export function ShopProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast()
  const { status } = useAccount()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [said, setSaid] = useState<CartDto>(EMPTY)
  const [cartStatus, setCartStatus] = useState<ShopState['cartStatus']>('asking')
  const [wishlist, setWishlist] = usePersistentState<string[]>('wishlist', [])

  // Answers can overtake each other; only that of the newest question is shown.
  const turn = useRef(0)
  /** What was asked for and is not answered yet: a second tap counts from there. */
  const wanted = useRef(new Map<string, number>())
  const showCart = useCallback((c: CartDto) => { turn.current++; setSaid(c); setCartStatus('known') }, [])
  const reloadCart = useCallback(async () => {
    const mine = ++turn.current
    try { const c = await call<CartDto>('GET', '/cart'); if (mine === turn.current) { setSaid(c); setCartStatus('known') } } catch { if (mine === turn.current) setCartStatus((s) => (s === 'known' ? s : 'away')) }
  }, [])
  // At the start, and again after signing in (the guest's cart comes along) and out.
  const known = status === 'in' || status === 'guest'
  useEffect(() => { if (known) void reloadCart(); else if (status === 'away') setCartStatus((s) => (s === 'known' ? s : 'away')) }, [status, known, reloadCart])
  const last = useRef(cartStatus)
  useEffect(() => { last.current = cartStatus }, [cartStatus])
  useEffect(() => { if (last.current === 'away') void reloadCart() }, [pathname, reloadCart])

  const cart = useMemo(() => said.lines.map(rowOf), [said])
  const totals = useMemo(() => ({ count: said.count, subtotal: toman(said.grossIrr), discount: toman(said.discountIrr), total: toman(said.totalIrr) }), [said])
  const now = useRef(cart)
  useEffect(() => { now.current = cart }, [cart])

  const put = useCallback(async (id: string, qty: number) => {
    const mine = ++turn.current
    wanted.current.set(id, qty)
    try {
      const c = await call<CartDto>('PUT', `/cart/items/${id}`, { qty })
      if (mine === turn.current) { setSaid(c); setCartStatus('known') }
    } finally {
      if (wanted.current.get(id) === qty) wanted.current.delete(id)
      // The server may have handled two taps in the other order; when both are answered, its cart is read once more.
      if (mine !== turn.current && wanted.current.size === 0) void reloadCart()
    }
  }, [reloadCart])
  const qtyOf = (id: string) => wanted.current.get(id) ?? now.current.find((r) => r.id === id)?.qty ?? 0

  const addToCart = useCallback<ShopState['addToCart']>((id, qty) => put(id, Math.min(MAX_QTY, qtyOf(id) + qty)), [put])
  const removeLine = useCallback(async (id: string) => {
    const mine = ++turn.current
    try { const c = await call<CartDto>('DELETE', `/cart/items/${id}`); if (mine === turn.current) setSaid(c) } catch (e) { showToast(explain(e)) }
  }, [showToast])
  const changeQty = useCallback((id: string, by: number) => {
    const line = now.current.find((r) => r.id === id), from = qtyOf(id)
    // Fewer than wanted are left: the first tap on «less» goes to what there is.
    const next = by < 0 && line && line.most > 0 && from > line.most ? line.most : from + by
    if (next > MAX_QTY) return showToast('از هر کالا حداکثر ۱۰ عدد در یک سفارش ثبت می‌شود.')
    if (next < 1) return void removeLine(id)
    put(id, next).catch((e: unknown) => { showToast(explain(e)); void reloadCart() })
  }, [put, removeLine, reloadCart, showToast])

  const asking = useRef(new Set<string>())
  const quickAdd = useCallback(async (slug: string) => {
    if (asking.current.has(slug)) return // a second tap while the first one waits
    asking.current.add(slug)
    try {
      const p = await api<ProductDto>(`/products/${slug}`), v = firstToBuy(p)
      if (!v) return showToast('این محصول فعلاً ناموجود است.')
      // The customer chooses colour and size, never the shop.
      if (p.variants.length > 1) { showToast('رنگ و سایز را انتخاب کنید.'); return void navigate(`/product/${p.slug}`) }
      await addToCart(v.id, 1)
      showToast('محصول به سبد خرید افزوده شد.')
    } catch (e) { showToast(e instanceof ApiError && e.status === 409 ? explain(e) : 'افزودن به سبد انجام نشد. لطفاً دوباره تلاش کنید.') } finally { asking.current.delete(slug) }
  }, [addToCart, showToast, navigate])

  const isWished = useCallback((slug: string) => wishlist.includes(slug), [wishlist])
  const toggleWish = useCallback((slug: string) => setWishlist((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [slug, ...prev])), [setWishlist])
  const removeWish = useCallback((slug: string) => setWishlist((prev) => prev.filter((s) => s !== slug)), [setWishlist])

  const value = useMemo<ShopState>(
    () => ({ cart, totals, cartReady: said.ready, cartStatus, reloadCart, showCart, addToCart, quickAdd, changeQty, removeLine, wishlist, isWished, toggleWish, removeWish }),
    [cart, totals, said.ready, cartStatus, reloadCart, showCart, addToCart, quickAdd, changeQty, removeLine, wishlist, isWished, toggleWish, removeWish],
  )
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>
}
