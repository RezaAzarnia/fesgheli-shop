import { useCallback, useMemo, type ReactNode } from 'react'
import { defaultVariant, getProduct } from '../data/products'
import { initialAddresses } from '../data/account'
import { usePersistentState } from '../hooks/usePersistentState'
import { useToast } from './toast'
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
        const product = getProduct(l.slug)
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
    (slug, opts = {}) => {
      const product = getProduct(slug)
      if (!product) return
      const def = defaultVariant(product)
      const size = opts.size ?? def.size
      const color = opts.color ?? def.color
      const qty = opts.qty ?? 1
      setLines((prev) => {
        const existing = prev.find((l) => l.slug === slug && l.size === size && l.color === color)
        if (existing) return prev.map((l) => (l === existing ? { ...l, qty: Math.min(MAX_QTY, l.qty + qty) } : l))
        return [...prev, { id: `l${Date.now().toString(36)}`, slug, size, color, qty }]
      })
      if (!opts.silent) showToast('محصول به سبد خرید افزوده شد.')
    },
    [setLines, showToast],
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
    [cart, totals, addToCart, setQty, removeLine, clearCart, promoCode, applyPromo, wishlist, isWished, toggleWish, removeWish, checkout, updateCheckout],
  )

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>
}
