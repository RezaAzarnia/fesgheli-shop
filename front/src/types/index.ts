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
  rating: number
  reviewCount: number
  sales: number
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
  /** Shop-card CTA variant from ui/_7 ("مشاهده جزئیات" vs "انتخاب سایز"). */
  shopCta?: 'details' | 'size'
  /** Secondary line on small related-product cards (ui/v3_1, ui/_1). */
  shortNote?: string
  wishlist?: WishlistPresentation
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
  rating?: number
  inStock: boolean
  shortNote?: string
}

export type CartLine = {
  id: string
  slug: string
  size: string
  color: string
  qty: number
  /** Of real goods: the variant, and what to show of it. The lines of the demonstration have neither. */
  variantId?: string
  shown?: Card
}

export type OrderStatus = 'processing' | 'delivered' | 'shipped' | 'awaiting-payment'

export type OrderItem = {
  slug: string
  color: string
  size: string
  qty: number
  /** Unit price paid and pre-discount unit price, frozen at purchase time. */
  unitPrice: number
  unitCompareAt?: number
  /** Extra descriptive line shown on order/invoice rows. */
  detail?: string
  /** Real goods: what to show of them. Those of the demonstration are looked up by their address. */
  shown?: Card
}

export type Address = {
  id: string
  title: string
  subtitle: string
  icon: 'home' | 'office'
  recipient: string
  phone: string
  province: string
  city: string
  street: string
  postalCode: string
  note?: string
  lat?: number
  lng?: number
}

export type ShipTo = {
  recipient: string
  phone: string
  /** Full postal address line, e.g. «تهران، خیابان ملاصدرا، …» */
  address: string
  postalCode: string
}

export type Order = {
  id: string
  date: string
  time: string
  status: OrderStatus
  items: OrderItem[]
  shippingMethod: string
  shippingNote: string
  shippingCost: number
  deliverySlot: string
  deliveredNote?: string
  shipTo: ShipTo
  payment: {
    gateway: string
    trackingCode: string
    referenceCode: string
    maskedCard: string
    paidAt: string
  }
}

export type Profile = {
  firstName: string
  lastName: string
  phone: string
  email: string
  memberSince: string
}
