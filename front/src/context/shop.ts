import { createContext, useContext } from 'react'
import type { Card, CartLine } from '../types'

export const FREE_SHIPPING_THRESHOLD = 800000
export const STANDARD_SHIPPING_COST = 42000
/** Codes accepted by the demo discount field (GHAN1403 appears in the cart reference, NOOR1403 in ui/v3_2). */
export const PROMO_CODES: Record<string, number> = { GHAN1403: 50000, NOOR1403: 50000 }

export type CartRow = CartLine & { product: Card }

export type CartTotals = {
  /** Number of pieces (sum of quantities). */
  count: number
  /** Sum of pre-discount prices. */
  subtotal: number
  /** Product discounts ("سود شما از خرید"). */
  discount: number
  /** Promo-code discount. */
  promo: number
  shipping: number
  freeShipping: boolean
  total: number
}

export type CheckoutInfo = {
  addressId: string | null
  recipient: string
  phone: string
  province: string
  city: string
  street: string
  postalCode: string
  neighborhood: string
  dayIndex: number
  slotIndex: number
  courierNote: string
  paymentMethod: 'pasargad' | 'melli' | 'mellat' | 'shetab'
  agreed: boolean
  lat?: number
  lng?: number
}

export type ShopState = {
  cart: CartRow[]
  totals: CartTotals
  /** Without a message: the product page shows its own. */
  addToCart: (line: { variantId: string; color: string; size: string; shown: Card }, qty: number) => void
  /** One tap on a card: asks the server for the first variant that can be bought now, and says how it went. */
  quickAdd: (slug: string) => void
  setQty: (lineId: string, qty: number) => void
  removeLine: (lineId: string) => void
  clearCart: () => void
  promoCode: string | null
  applyPromo: (code: string) => boolean
  wishlist: string[]
  isWished: (slug: string) => boolean
  toggleWish: (slug: string) => void
  removeWish: (slug: string) => void
  checkout: CheckoutInfo
  updateCheckout: (patch: Partial<CheckoutInfo>) => void
}

export const ShopContext = createContext<ShopState | null>(null)

export function useShop(): ShopState {
  const ctx = useContext(ShopContext)
  if (!ctx) throw new Error('useShop must be used inside <ShopProvider>')
  return ctx
}
