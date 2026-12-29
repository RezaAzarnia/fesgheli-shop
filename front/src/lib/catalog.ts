import { VIEWS } from '../data/categories'
import { demoRating } from '../data/demoRatings'
import type { Card } from '../types'
import type { CardDto, PictureDto, ProductDto, VariantDto } from './api'

/** The slider while the server has not said what the goods cost. */
export const PRICE_MIN = 100000
export const PRICE_MAX = 900000
export const PRICE_STEP = 10000
export const PAGE_SIZE = 12
const NEW_DAYS = 30

export type SortId = 'newest' | 'popular' | 'bestselling' | 'discount' | 'cheap' | 'expensive'

export const SORTS: { id: SortId; label: string }[] = [
  { id: 'newest', label: 'جدیدترین' },
  { id: 'popular', label: 'محبوب‌ترین' },
  { id: 'bestselling', label: 'پرفروش‌ترین' },
  { id: 'discount', label: 'بیشترین تخفیف' },
  { id: 'cheap', label: 'ارزان‌ترین' },
  { id: 'expensive', label: 'گران‌ترین' },
]
/** The server knows no ratings and no sales yet, so these two show the newest until the owner decides about them. */
const NOT_KNOWN: SortId[] = ['popular', 'bestselling']

export const AGES: { id: string; label: string }[] = [
  { id: '0-3', label: '۰ تا ۳ ماه' },
  { id: '3-6', label: '۳ تا ۶ ماه' },
  { id: '6-12', label: '۶ تا ۱۲ ماه' },
  { id: '12-18', label: '۱۲ تا ۱۸ ماه' },
  { id: '18-24', label: '۱۸ تا ۲۴ ماه' },
  { id: '24-36', label: '۲ تا ۳ سال' },
]

/** Always offered (D-28); other sizes in numbers follow when goods have them. */
export const SIZES = ['۳۰', '۳۵', '۴۰', '۴۵', '۵۰']
export const isNumericSize = (label: string) => /^[۰-۹]+$/.test(label)

/** The short words beside a fabric. A fabric without one shows its number of goods. */
export const FABRIC_TAGS: Record<string, string> = { cotton: 'خالص', waffle: 'ضد تعریق', linen: 'خنک', merino: 'ضد خارش' }

export type Filters = {
  categories: string[]
  ages: string[]
  sizes: string[]
  /** Codes of attributes of the group FABRIC. */
  fabrics: string[]
  /** Families of colours. */
  tones: string[]
  /** In toman; null: the customer has not moved the slider. */
  priceMin: number | null
  priceMax: number | null
  inStockOnly: boolean
  discountOnly: boolean
  text: string
}

export const EMPTY_FILTERS: Filters = { categories: [], ages: [], sizes: [], fabrics: [], tones: [], priceMin: null, priceMax: null, inStockOnly: false, discountOnly: false, text: '' }

export type ShopScope = { kind: 'shop' } | { kind: 'category'; slug: string } | { kind: 'search'; query: string }

/** What a scope and the filters mean to the server. Without order, page and counts. */
export function queryOf(scope: ShopScope, f: Filters): URLSearchParams {
  const q = new URLSearchParams()
  const view = scope.kind === 'category' ? VIEWS[scope.slug] : undefined
  // Ages chosen inside an age view replace its wider age; only narrower ones are offered there.
  for (const [k, v] of Object.entries(view?.query ?? {})) if (!(k === 'age' && f.ages.length)) q.append(k, v)
  const words = [scope.kind === 'search' ? scope.query : '', f.text].join(' ').trim().slice(0, 80)
  if (words) q.set('q', words)
  for (const c of f.categories) q.append('category', c)
  for (const a of f.ages) q.append('age', a)
  for (const s of f.sizes) q.append('size', s)
  for (const x of f.fabrics) q.append('attribute', `FABRIC:${x}`)
  for (const t of f.tones) q.append('color', t)
  if (f.priceMin !== null) q.set('minPriceIrr', String(f.priceMin * 10))
  if (f.priceMax !== null) q.set('maxPriceIrr', String(f.priceMax * 10))
  if (f.inStockOnly) q.set('inStock', 'true')
  if (f.discountOnly) q.set('discount', 'true')
  return q
}

export function listPath(query: URLSearchParams, more: Record<string, string>): string {
  const q = new URLSearchParams(query)
  for (const [k, v] of Object.entries(more)) q.set(k, v)
  return `/products?${q}`
}
export const serverSort = (sort: SortId) => (NOT_KNOWN.includes(sort) ? 'newest' : sort)

export function isSortId(v: string | null): v is SortId {
  return SORTS.some((s) => s.id === v)
}

export function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

/** Rials as text to toman. An odd rial stays visible as a fraction. */
export const toman = (irr: string) => Number(irr) / 10

export function prices(p: { priceIrr: string; compareAtIrr: string | null }): Pick<Card, 'price' | 'compareAt' | 'discount'> {
  const price = toman(p.priceIrr)
  if (!p.compareAtIrr) return { price }
  const compareAt = toman(p.compareAtIrr)
  return { price, compareAt, discount: Math.round((1 - price / compareAt) * 100) || undefined }
}

/** The smallest file that is at least this wide, otherwise the widest one. */
export function pictureUrl(p: PictureDto | undefined, width: number): string {
  return (p?.sources.find((s) => s.width >= width) ?? p?.sources.at(-1))?.url ?? ''
}
const files = (p: PictureDto | undefined) => ({ image: pictureUrl(p, 640), srcSet: p?.sources.filter((s) => s.width <= 1080).map((s) => `${s.url} ${s.width}w`).join(', ') || undefined })

export function cardOf(d: CardDto): Card {
  return {
    slug: d.slug,
    name: d.name,
    caption: d.subtitle ?? '',
    ...files(d.pictures[0]),
    ...prices(d),
    from: d.severalPrices || undefined,
    isNew: Date.now() - Date.parse(d.publishedAt) < NEW_DAYS * 86_400_000,
    rating: demoRating(d.slug)?.rating,
    inStock: d.stock !== 'OUT',
  }
}

/** A chosen variant as the cart shows it. */
export function variantCard(p: ProductDto, v: VariantDto): Card {
  return { slug: p.slug, name: p.name, caption: p.subtitle ?? '', ...files(p.pictures.find((x) => x.color === v.color) ?? p.pictures[0]), ...prices(v), inStock: v.stock !== 'OUT' }
}
export const firstToBuy = (p: ProductDto) => p.variants.find((v) => v.stock !== 'OUT')
