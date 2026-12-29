import { useCallback, useMemo, useRef, type ReactNode } from 'react'
import { shownOf } from '../data/products'
import { initialAddresses } from '../data/account'
import { usePersistentState } from '../hooks/usePersistentState'
import { useToast } from './toast'
import { api, type ProductDto } from '../lib/api'
import { firstToBuy, variantCard } from '../lib/catalog'
import type { CartLine } from '../types'
import {
  FREE_SHIPPING_THRESHOLD,
  PROMO_CODES,
  STANDARD_SHIPPING_COST,
  ShopContext,
  type CartRow,
  type CheckoutInfo,
  type ShopState,
} from './shop'

// Demo contents matching the approved cart (ui/v2) and wishlist (ui/_1) on first visit.
const INITIAL_CART: CartLine[] = [
  { id: 'l1', slug: 'wooden-button-waffle-romper', color: 'ماسه گرم', size: '۳ تا ۶ ماه', qty: 1 },
  { id: 'l2', slug: 'hazelnut-bear-romper', color: 'کرم استخوانی', size: '۶ تا ۱۲ ماه', qty: 1 },
  { id: 'l3', slug: 'velvet-bow-party-dress', color: 'صورتی ملایم', size: '۱۲ تا ۱۸ ماه', qty: 1 },
]
const INITIAL_WISHLIST = ['hazelnut-bear-romper', 'velvet-bow-party-dress', 'merino-milk-blanket', 'leather-lace-up-booties']

const home = initialAddresses[0]
const INITIAL_CHECKOUT: CheckoutInfo = {
  addressId: home.id,
  recipient: home.recipient,
  phone: home.phone,
  province: home.province,
  city: home.city,
  street: home.street,
  postalCode: home.postalCode,
  neighborhood: '',
  dayIndex: 0,
  slotIndex: 0,
  courierNote: '',
  paymentMethod: 'pasargad',
  agreed: true,
}

const MAX_QTY = 10

export function ShopProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast()
  const [lines, setLines] = usePersistentState<CartLine[]>('cart', INITIAL_CART)
  const [wishlist, setWishlist] = usePersistentState<string[]>('wishlist', INITIAL_WISHLIST)
  const [promoCode, setPromoCode] = usePersistentState<string | null>('promo', null)
  const [checkout, setCheckout] = usePersistentState<CheckoutInfo>('checkout', INITIAL_CHECKOUT)

  const cart = useMemo<CartRow[]>(
    () =>
      lines.flatMap((l) => {
        const product = shownOf(l)
        return product ? [{ ...l, product }] : []
      }),
    [lines],
  )

  const totals = useMemo(() => {
    const count = cart.reduce((n, r) => n + r.qty, 0)
    const subtotal = cart.reduce((s, r) => s + (r.product.compareAt ?? r.product.price) * r.qty, 0)
    const paid = cart.reduce((s, r) => s + r.product.price * r.qty, 0)
    const promo = promoCode && count > 0 ? Math.min(PROMO_CODES[promoCode] ?? 0, paid) : 0
    const freeShipping = paid >= FREE_SHIPPING_THRESHOLD
    const shipping = count === 0 || freeShipping ? 0 : STANDARD_SHIPPING_COST
    return { count, subtotal, discount: subtotal - paid, promo, shipping, freeShipping, total: paid - promo + shipping }
  }, [cart, promoCode])

  const addToCart = useCallback<ShopState['addToCart']>(
    ({ variantId, color, size, shown }, qty) =>
      setLines((prev) => {
        // The sample lines know no variant, but they are the same goods.
        const same = (l: CartLine) => l.variantId === variantId || (!l.variantId && l.slug === shown.slug && l.size === size && l.color === color)
        if (prev.some(same)) return prev.map((l) => (same(l) ? { ...l, variantId, shown, qty: Math.min(MAX_QTY, l.qty + qty) } : l))
        return [...prev, { id: `l${Date.now().toString(36)}`, slug: shown.slug, size, color, qty, variantId, shown }]
      }),
    [setLines],
  )

  const asking = useRef(new Set<string>())
  const quickAdd = useCallback(
    async (slug: string) => {
      if (asking.current.has(slug)) return // a second tap while the first one waits
      asking.current.add(slug)
      try {
        const p = await api<ProductDto>(`/products/${slug}`)
        const v = firstToBuy(p)
        if (!v) return showToast('این محصول فعلاً ناموجود است.')
        addToCart({ variantId: v.id, color: p.colors.find((c) => c.code === v.color)?.name ?? '', size: v.size, shown: variantCard(p, v) }, 1)
        showToast('محصول به سبد خرید افزوده شد.')
      } catch {
        showToast('افزودن به سبد انجام نشد. لطفاً دوباره تلاش کنید.')
      } finally {
        asking.current.delete(slug)
      }
    },
    [addToCart, showToast],
  )

  const setQty = useCallback(
    (lineId: string, qty: number) => setLines((prev) => prev.map((l) => (l.id === lineId ? { ...l, qty: Math.max(1, Math.min(MAX_QTY, qty)) } : l))),
    [setLines],
  )
  const removeLine = useCallback((lineId: string) => setLines((prev) => prev.filter((l) => l.id !== lineId)), [setLines])
  const clearCart = useCallback(() => {
    setLines([])
    setPromoCode(null)
  }, [setLines, setPromoCode])

  const applyPromo = useCallback(
    (code: string) => {
      const normalized = code.trim().toUpperCase()
      if (!(normalized in PROMO_CODES)) return false
      setPromoCode(normalized)
      return true
    },
    [setPromoCode],
  )

  const isWished = useCallback((slug: string) => wishlist.includes(slug), [wishlist])
  const toggleWish = useCallback(
    (slug: string) => setWishlist((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [slug, ...prev])),
    [setWishlist],
  )
  const removeWish = useCallback((slug: string) => setWishlist((prev) => prev.filter((s) => s !== slug)), [setWishlist])

  const updateCheckout = useCallback((patch: Partial<CheckoutInfo>) => setCheckout((prev) => ({ ...prev, ...patch })), [setCheckout])

  const value = useMemo<ShopState>(
    () => ({
      cart,
      totals,
      addToCart,
      quickAdd,
      setQty,
      removeLine,
      clearCart,
      promoCode,
      applyPromo,
      wishlist,
      isWished,
      toggleWish,
      removeWish,
      checkout,
      updateCheckout,
    }),
    [cart, totals, addToCart, quickAdd, setQty, removeLine, clearCart, promoCode, applyPromo, wishlist, isWished, toggleWish, removeWish, checkout, updateCheckout],
  )

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>
}
