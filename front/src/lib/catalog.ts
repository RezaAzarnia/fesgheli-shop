import { categories } from '../data/categories'
import type { AgeId, CategorySlug, FabricId, Product, ToneId } from '../types'

export const PRICE_MIN = 100000
export const PRICE_MAX = 900000
export const PRICE_STEP = 10000
export const PAGE_SIZE = 12

export type SortId = 'newest' | 'popular' | 'bestselling' | 'discount' | 'cheap' | 'expensive'

export const SORTS: { id: SortId; label: string }[] = [
  { id: 'newest', label: 'جدیدترین' },
  { id: 'popular', label: 'محبوب‌ترین' },
  { id: 'bestselling', label: 'پرفروش‌ترین' },
  { id: 'discount', label: 'بیشترین تخفیف' },
  { id: 'cheap', label: 'ارزان‌ترین' },
  { id: 'expensive', label: 'گران‌ترین' },
]

export const AGES: { id: AgeId; label: string }[] = [
  { id: '0-3', label: '۰ تا ۳ ماه' },
  { id: '3-6', label: '۳ تا ۶ ماه' },
  { id: '6-12', label: '۶ تا ۱۲ ماه' },
  { id: '12-18', label: '۱۲ تا ۱۸ ماه' },
  { id: '18-24', label: '۱۸ تا ۲۴ ماه' },
  { id: '2-3y', label: '۲ تا ۳ سال' },
]

export const SIZES = [30, 35, 40, 45, 50]

export const FABRICS: { id: FabricId; label: string; tag: string }[] = [
  { id: 'organic', label: '۱۰۰٪ پنبه ارگانیک', tag: 'خالص' },
  { id: 'waffle', label: 'بافت وافل تنفس‌پذیر', tag: 'ضد تعریق' },
  { id: 'linen', label: 'کتان و لنین شسته‌شده', tag: 'خنک' },
  { id: 'merino', label: 'نخ پشمی مرینوس دستباف', tag: 'ضد خارش' },
]

export const TONES: { id: ToneId; label: string; swatch: string }[] = [
  { id: 'cream', label: 'شیری و کرم', swatch: '#FAF6F0' },
  { id: 'terracotta', label: 'تراکوتا', swatch: '#AE6047' },
  { id: 'latte', label: 'بژ لاته', swatch: '#F1E7DC' },
  { id: 'sand', label: 'ماسه‌ای', swatch: '#EFE9E0' },
]

export type Filters = {
  categories: CategorySlug[]
  ages: AgeId[]
  sizes: number[]
  fabrics: FabricId[]
  tones: ToneId[]
  priceMin: number
  priceMax: number
  inStockOnly: boolean
  discountOnly: boolean
  text: string
}

export const EMPTY_FILTERS: Filters = {
  categories: [],
  ages: [],
  sizes: [],
  fabrics: [],
  tones: [],
  priceMin: PRICE_MIN,
  priceMax: PRICE_MAX,
  inStockOnly: false,
  discountOnly: false,
  text: '',
}

/** Normalises Arabic/Persian letter variants, digits and ZWNJ for forgiving search. */
export function normalizeText(s: string): string {
  return s
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[‌‏‎]/g, ' ')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export function matchesText(product: Product, query: string): boolean {
  const q = normalizeText(query)
  if (!q) return true
  const catNames = product.categories.map((slug) => categories.find((c) => c.slug === slug)?.name ?? '').join(' ')
  const haystack = normalizeText(`${product.name} ${product.caption} ${catNames} ${product.colors.map((c) => c.name).join(' ')}`)
  return q.split(' ').every((word) => haystack.includes(word))
}

export function applyFilters(list: Product[], f: Filters): Product[] {
  return list.filter(
    (p) =>
      (f.categories.length === 0 || f.categories.some((c) => p.categories.includes(c))) &&
      (f.ages.length === 0 || f.ages.some((a) => p.ages.includes(a))) &&
      (f.sizes.length === 0 || f.sizes.some((s) => p.sizes.includes(s))) &&
      (f.fabrics.length === 0 || (p.fabric !== undefined && f.fabrics.includes(p.fabric))) &&
      (f.tones.length === 0 || (p.tone !== undefined && f.tones.includes(p.tone))) &&
      p.price >= f.priceMin &&
      p.price <= f.priceMax &&
      (!f.inStockOnly || p.inStock) &&
      (!f.discountOnly || Boolean(p.discount)) &&
      matchesText(p, f.text),
  )
}

export function sortProducts(list: Product[], sort: SortId, order: Product[]): Product[] {
  const idx = new Map(order.map((p, i) => [p.slug, i]))
  const copy = [...list]
  switch (sort) {
    case 'popular':
      return copy.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
    case 'bestselling':
      return copy.sort((a, b) => b.sales - a.sales)
    case 'discount':
      return copy.sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0))
    case 'cheap':
      return copy.sort((a, b) => a.price - b.price)
    case 'expensive':
      return copy.sort((a, b) => b.price - a.price)
    default:
      return copy.sort((a, b) => (idx.get(a.slug) ?? 0) - (idx.get(b.slug) ?? 0))
  }
}

export function isSortId(v: string | null): v is SortId {
  return SORTS.some((s) => s.id === v)
}

export function toggleIn<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}
