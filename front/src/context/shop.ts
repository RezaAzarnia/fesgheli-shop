import { createContext, useContext } from 'react'
import type { CartDto, LineState } from '../lib/server'
import type { Card } from '../types'

export type CartRow = {
  /** The variant: a cart has each of them once. */
  id: string
  slug: string
  size: string
  color: string
  qty: number
  state: LineState
  most: number
  /** The price when the customer last changed the line, if it is another one now. In toman. */
  earlier?: number
  product: Card
}

/** All of it from the server, in toman. What sending costs is known only with an address. */
export type CartTotals = { count: number; subtotal: number; discount: number; total: number }

export type ShopState = {
  cart: CartRow[]
  totals: CartTotals
  /** false: something in it must be changed before it can be ordered. */
  cartReady: boolean
  cartStatus: 'asking' | 'known' | 'away'
  reloadCart: () => Promise<void>
  showCart: (cart: CartDto) => void
  /** Adds to what is there already. Fails with the answer of the server. */
  addToCart: (variantId: string, qty: number) => Promise<void>
  /** One tap on a card: asks the server for the first variant that can be bought now, and says how it went. */
  quickAdd: (slug: string) => void
  /** Down to nothing removes the line. */
  changeQty: (id: string, by: number) => void
  removeLine: (id: string) => Promise<void>
  wishlist: string[]
  isWished: (slug: string) => boolean
  toggleWish: (slug: string) => void
  removeWish: (slug: string) => void
}

export const ShopContext = createContext<ShopState | null>(null)

export function useShop(): ShopState {
  const ctx = useContext(ShopContext)
  if (!ctx) throw new Error('useShop must be used inside <ShopProvider>')
  return ctx
}
