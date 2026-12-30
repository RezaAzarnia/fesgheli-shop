export type CategorySlug =
  | 'rompers'
  | 'girls'
  | 'boys'
  | 'hospital-set'
  | 'bodysuits'
  | 'knitwear'
  | 'pants'
  | 'accessories'
  | 'dresses'
  | 'blankets'
  | 'newborn'
  | 'sleepwear'

export type AgeId = '0-3' | '3-6' | '6-12' | '12-18' | '18-24' | '2-3y'
export type FabricId = 'organic' | 'waffle' | 'linen' | 'merino'
export type ToneId = 'cream' | 'terracotta' | 'latte' | 'sand'

export type ProductColor = { name: string; swatch: string }

/** Small presentation details the approved wishlist card (ui/_1) shows per product. */
export type WishlistPresentation = {
  typeLabel: string
  stockLabel: string
  detailLine: string
  badge?: { label: string; style: 'discount' | 'collection' }
  material?: { label: string; icon: 'leaf' | 'star' | 'shield' }
}

export type Product = {
  slug: string
  name: string
  /** "سرهمی نوزادی • پنبه وافل" — the small caption above card titles. */
  caption: string
  categories: CategorySlug[]
  image: string
  gallery?: string[]
  price: number
  compareAt?: number
  /** Discount percentage exactly as printed in the designs. */
  discount?: number
  isNew?: boolean
  inStock: boolean
  fabric?: FabricId
  tone?: ToneId
  ages: AgeId[]
  /** Standard numeric sizes used by the shop filter (۳۰ … ۵۰). */
  sizes: number[]
  /** Size choices shown on the product page. */
  sizeOptions: string[]
  colors: ProductColor[]
  /** One-sentence note under the title on the product page. */
  note: string
  /** The approved long text of the flagship product (ui/v3_1), after the note. */
  details?: string[]
  /** Secondary line on small related-product cards (ui/v3_1, ui/_1). */
  shortNote?: string
}

/** What a card, a line of the cart or a row of an order shows of a product. */
export type Card = {
  slug: string
  name: string
  caption: string
  image: string
  srcSet?: string
  /** In toman. */
  price: number
  compareAt?: number
  discount?: number
  /** Other variants cost more. */
  from?: boolean
  isNew?: boolean
  inStock: boolean
  shortNote?: string
}

/** How a customer sees the states of an order (docs/modules/orders.md). */
export type OrderStatus = 'awaiting-payment' | 'review' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'expired'

export type OrderItem = {
  key: string
  /** null: not in the shop any more, so there is no page to open. */
  slug: string | null
  name: string
  image: string
  color: string
  size: string
  qty: number
  /** In toman, frozen when the order was made. */
  unitPrice: number
  unitGross: number
}

export type ShipTo = {
  recipient: string
  phone: string
  /** The whole address in one line, such as «تهران، خیابان ملاصدرا، …» */
  address: string
  postalCode: string
}

export type Order = {
  id: string
  date: string
  time: string
  status: OrderStatus
  items: OrderItem[]
  /** Pieces. */
  count: number
  total: number
  trackingCode: string | null
  shipTo: ShipTo
}

export type OrderDetails = Order & {
  subtotal: number
  discount: number
  shipping: number
  shippingMethod: string
  refundDue: number
  canPay: boolean
  awaiting: boolean
  /** The payment page is still open and nothing was decided on it. */
  payOpen: boolean
  canCancel: boolean
  /** Until then the goods are held. */
  payUntil: string
  /** Only of a confirmed payment. */
  payment: { gateway: string; test: boolean; reference: string; maskedCard: string; paidAt: string } | null
  /** When the order reached a state, such as «۲۴ آبان — ۱۴:۳۵». */
  reached: Partial<Record<'PAID' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'EXPIRED', string>>
}

export type Profile = { firstName: string; lastName: string; phone: string }
