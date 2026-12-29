import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Icon } from '../components/common/Icon'
import { CardsWaiting, ServerAway, ServerAwayPage } from '../components/common/ServerAway'
import { ShopProductCard } from '../components/products/ShopProductCard'
import { VIEWS } from '../data/categories'
import { useDelayed } from '../hooks/useDelayed'
import { retryFailed, useApi, type ListDto, type TopCategoryDto } from '../lib/api'
import {
  AGES,
  EMPTY_FILTERS,
  FABRIC_TAGS,
  PAGE_SIZE,
  PRICE_MAX,
  PRICE_MIN,
  PRICE_STEP,
  SIZES,
  SORTS,
  cardOf,
  isNumericSize,
  isSortId,
  listPath,
  queryOf,
  serverSort,
  toggleIn,
  toman,
  type Filters,
  type ShopScope,
  type SortId,
} from '../lib/catalog'
import { cx, formatPrice, toFa } from '../lib/format'
import { NotFoundPage } from './NotFoundPage'

const CHECKBOX = 'w-4 h-4 rounded text-accent-terracotta accent-accent-terracotta focus:ring-0 cursor-pointer'
const CHIP_ON_AGE = 'age-filter-chip px-3 py-1.5 rounded-lg text-xs font-semibold bg-accent-terracotta text-on-primary transition-all'
const CHIP_OFF_AGE = 'age-filter-chip px-3 py-1.5 rounded-lg text-xs font-medium bg-surface-ivory border border-border-warm text-text-espresso hover:border-accent-terracotta transition-all'
const CHIP_ON_SIZE = 'size-filter-chip py-1.5 rounded-lg text-xs font-bold bg-accent-terracotta text-on-primary transition-colors text-center'
const CHIP_OFF_SIZE = 'size-filter-chip py-1.5 rounded-lg text-xs font-medium bg-surface-ivory border border-border-warm text-text-espresso hover:border-accent-terracotta transition-colors text-center'

const isDark = (hex: string) => [1, 3, 5].reduce((sum, i) => sum + parseInt(hex.slice(i, i + 2), 16), 0) < 450

function Accordion({ title, open, onToggle, children, panelClass }: { title: string; open: boolean; onToggle: () => void; children: ReactNode; panelClass: string }) {
  return (
    <div className="border-b border-border-warm/60 pb-4">
      <button className="w-full flex items-center justify-between text-text-espresso font-bold text-sm mb-2.5 text-right" type="button" onClick={onToggle} aria-expanded={open}>
        <span>{title}</span>
        <Icon name="expand_more" className={cx('text-[18px] text-text-muted transition-transform', !open && 'rotate-180')} />
      </button>
      {open && <div className={panelClass}>{children}</div>}
    </div>
  )
}

/**
 * «/shop», «/category/:slug» and «/search?q=» (with results) — ui/_7.
 * Category and search views reuse the approved shop layout. "nothingFound" replaces the page when a search alone finds nothing.
 */
export function ShopPage({ scope, nothingFound }: { scope: ShopScope; nothingFound?: ReactNode }) {
  const [params, setParams] = useSearchParams()
  const view0 = scope.kind === 'category' ? VIEWS[scope.slug] : undefined

  // The category of the page is itself a ticked choice, so the customer sees why these goods are here.
  const ownCategories = scope.kind === 'category' && !view0 ? [scope.slug] : []
  const initialFilters = (): Filters => ({ ...EMPTY_FILTERS, categories: ownCategories, discountOnly: params.get('discount') === '1' })

  const [filters, setFilters] = useState<Filters>(initialFilters)
  const [open, setOpen] = useState({ cat: true, age: true, size: true, fabric: true, color: true, price: true })
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [sortDrawerOpen, setSortDrawerOpen] = useState(false)
  const [view, setView] = useState<'grid' | 'list'>('grid')

  // Lock body scroll when mobile drawers are open
  useEffect(() => {
    if (drawerOpen || sortDrawerOpen) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = prev
      }
    }
  }, [drawerOpen, sortDrawerOpen])

  // Escape key closes mobile drawers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false)
        setSortDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Reset filters when the route scope or the ?discount flag changes.
  const scopeKey = `${scope.kind}:${scope.kind === 'category' ? scope.slug : scope.kind === 'search' ? scope.query : ''}:${params.get('discount')}`
  const [lastScopeKey, setLastScopeKey] = useState(scopeKey)
  if (lastScopeKey !== scopeKey) {
    setLastScopeKey(scopeKey)
    setFilters(initialFilters())
  }

  const sort: SortId = isSortId(params.get('sort')) ? (params.get('sort') as SortId) : 'newest'
  const page = Math.min(1000, Math.max(1, Math.trunc(Number(params.get('page'))) || 1))

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params)
    if (value === null) next.delete(key)
    else next.set(key, value)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: key !== 'page' })
  }

  const update = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }))
    if (page !== 1) setParam('page', null)
  }

  const categories = useApi<TopCategoryDto[]>('/categories')
  const tree = categories.data?.flatMap((c) => [c, ...c.children]) ?? []
  const categoryName = (slug: string) => tree.find((c) => c.slug === slug)?.name

  // Letters and the slider are asked for when the hand rests.
  const typed = useDelayed(`${filters.text}|${filters.priceMin ?? ''}|${filters.priceMax ?? ''}`, 300)
  const [text, min, max] = [typed.slice(0, typed.lastIndexOf('|', typed.lastIndexOf('|') - 1)), ...typed.split('|').slice(-2)]
  const query = queryOf(scope, { ...filters, text, priceMin: min ? Number(min) : null, priceMax: max ? Number(max) : null })
  const list = useApi<ListDto>(listPath(query, { sort: serverSort(sort), page: String(page), pageSize: String(PAGE_SIZE) }))
  // The counts apart from the goods: another page or order needs no new ones. "base": what there is to choose from here at all.
  const basePath = listPath(queryOf(scope, { ...EMPTY_FILTERS, categories: ownCategories }), { pageSize: '1', facets: 'true' })
  const countPath = listPath(query, { pageSize: '1', facets: 'true' })
  const baseAnswer = useApi<ListDto>(basePath)
  const countAnswer = useApi<ListDto>(countPath === basePath ? null : countPath)
  const base = baseAnswer.data?.facets ?? null
  const counts = countPath === basePath ? base : (countAnswer.data?.facets ?? null)

  const retry = () => retryFailed(categories, list, baseAnswer, countAnswer)

  const total = list.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pageItems = list.data?.items.map(cardOf) ?? []
  const beyond = !list.loading && list.data !== null && page > pageCount
  useEffect(() => {
    if (!beyond) return
    const next = new URLSearchParams(params)
    next.delete('page')
    if (pageCount > 1) next.set('page', String(pageCount))
    setParams(next, { replace: true })
  }, [beyond, pageCount, params, setParams])

  const numberOf = (n: number | undefined) => (counts ? toFa(n ?? 0) : '…')
  // The main categories that have goods here, and whatever is ticked.
  const categoryChoices = [
    ...(categories.data ?? []).filter((c) => base?.categories.some((x) => x.slug === c.slug) || filters.categories.includes(c.slug)),
    ...tree.filter((c) => filters.categories.includes(c.slug) && !categories.data!.some((x) => x.slug === c.slug)),
  ].map((c) => ({ ...c, count: numberOf(counts?.categories.find((x) => x.slug === c.slug)?.count) }))
  const ages = AGES.filter((a) => !view0?.ages || view0.ages.includes(a.id))
  const sizes = [...SIZES, ...(base?.sizes ?? []).map((s) => s.label).filter((l) => isNumericSize(l) && !SIZES.includes(l))]
  const fabrics = (base?.attributes ?? [])
    .filter((a) => a.group === 'FABRIC')
    .map((a) => ({ id: a.code, label: a.label, tag: FABRIC_TAGS[a.code] ?? numberOf(counts?.attributes.find((x) => x.group === 'FABRIC' && x.code === a.code)?.count) }))
  const tones = (base?.colors ?? []).map((c) => ({ id: c.family, label: c.family, swatch: c.hex }))

  // The slider runs over what the goods here cost.
  const limits = base?.minPriceIrr && base.maxPriceIrr ? [toman(base.minPriceIrr), toman(base.maxPriceIrr)] : [PRICE_MIN, PRICE_MAX]
  const lowest = Math.floor(limits[0] / PRICE_STEP) * PRICE_STEP
  const highest = Math.max(Math.ceil(limits[1] / PRICE_STEP) * PRICE_STEP, lowest + PRICE_STEP)
  const priceMin = Math.max(lowest, Math.min(filters.priceMin ?? lowest, highest - PRICE_STEP))
  const priceMax = Math.min(highest, Math.max(filters.priceMax ?? highest, lowest + PRICE_STEP))
  const setMin = (v: number) => update({ priceMin: v <= lowest ? null : Math.min(v, priceMax - PRICE_STEP) })
  const setMax = (v: number) => update({ priceMax: v >= highest ? null : Math.max(v, priceMin + PRICE_STEP) })

  // Active-filter badges (bar under the toolbar).
  const badges: { label: string; clear: () => void; accent?: boolean }[] = []
  for (const slug of filters.categories) {
    badges.push({ label: categoryName(slug) ?? '…', clear: () => update({ categories: filters.categories.filter((c) => c !== slug) }) })
  }
  if (filters.ages.length) {
    badges.push({ label: `رده سنی: ${AGES.filter((a) => filters.ages.includes(a.id)).map((a) => a.label).join('، ')}`, clear: () => update({ ages: [] }) })
  }
  if (filters.sizes.length) {
    badges.push({ label: `سایز: ${sizes.filter((x) => filters.sizes.includes(x)).join(' و ')}`, clear: () => update({ sizes: [] }) })
  }
  for (const fabric of filters.fabrics) {
    badges.push({ label: fabrics.find((x) => x.id === fabric)?.label ?? '…', clear: () => update({ fabrics: filters.fabrics.filter((x) => x !== fabric) }) })
  }
  for (const tone of filters.tones) {
    badges.push({ label: `رنگ: ${tone}`, clear: () => update({ tones: filters.tones.filter((x) => x !== tone) }) })
  }
  if (filters.priceMin !== null || filters.priceMax !== null) {
    badges.push({ label: `قیمت: ${formatPrice(priceMin)} تا ${formatPrice(priceMax)}`, clear: () => update({ priceMin: null, priceMax: null }) })
  }
  if (filters.text.trim()) badges.push({ label: `جستجو: ${filters.text.trim()}`, clear: () => update({ text: '' }) })
  if (filters.inStockOnly) badges.push({ label: 'فقط کالاهای موجود', clear: () => update({ inStockOnly: false }) })
  if (filters.discountOnly) badges.push({ label: 'تخفیف جشنواره', clear: () => update({ discountOnly: false }), accent: true })

  const clearAll = () => update({ ...EMPTY_FILTERS, categories: ownCategories })

  // The category of the page alone is no wish that could be cleared.
  const filtered = badges.length > ownCategories.filter((c) => filters.categories.includes(c)).length

  const title = scope.kind === 'category' ? (view0?.name ?? categoryName(scope.slug) ?? '…') : scope.kind === 'search' ? `نتایج جستجوی «${scope.query}»` : 'فروشگاه فسقلی'
  const minPct = ((priceMin - lowest) / (highest - lowest)) * 100
  const maxPct = ((highest - priceMax) / (highest - lowest)) * 100

  const pages: (number | '…')[] = []
  for (let i = 1; i <= pageCount; i++) {
    if (i <= 3 || i === pageCount || Math.abs(i - currentPage) <= 1) pages.push(i)
    else if (pages[pages.length - 1] !== '…') pages.push('…')
  }

  if (scope.kind === 'category' && !view0) {
    if (categories.error) return <ServerAwayPage retry={retry} />
    if (categories.data && !categoryName(scope.slug)) return <NotFoundPage />
  }
  if (nothingFound && !list.loading && list.data?.total === 0 && badges.length === 0 && page === 1) return nothingFound
  const number = list.data ? toFa(total) : '…'

  return (
    <main className="theme-shop w-full flex-1 pb-16 pt-2">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 md:px-8 lg:px-12">
        {/* Shop Header & Breadcrumb */}
        <div className="py-4 border-b border-border-warm/70 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <nav className="flex items-center gap-1.5 text-xs text-text-muted mb-1">
                <Link className="hover:text-accent-terracotta transition-colors" to="/">صفحه اصلی</Link>
                <span>/</span>
                {scope.kind === 'shop' ? (
                  <span className="text-text-espresso font-semibold">فروشگاه فسقلی</span>
                ) : (
                  <>
                    <Link className="hover:text-accent-terracotta transition-colors" to="/shop">فروشگاه فسقلی</Link>
                    <span>/</span>
                    <span className="text-text-espresso font-semibold">{scope.kind === 'search' ? 'نتایج جستجو' : title}</span>
                  </>
                )}
              </nav>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl md:text-3xl font-extrabold text-text-espresso tracking-tight">{title}</h1>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-secondary border border-border-warm text-xs text-text-roasted font-medium shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-stock-in"></span>
                  <span>{number} محصول منتخب</span>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-accent-terracotta text-on-primary text-xs font-medium shadow-sm hover:bg-accent-terracotta-deep transition-all"
                type="button"
                onClick={() => setDrawerOpen(true)}
              >
                <Icon name="tune" className="text-[16px]" />
                <span>فیلترها ({toFa(badges.length)})</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* DESKTOP FILTER SIDEBAR */}
          <aside className="hidden lg:block lg:col-span-4 xl:col-span-3.5">
            <div className="bg-surface-card rounded-2xl p-5 border border-border-warm shadow-sm space-y-5 sticky top-40">
              <div className="flex items-center justify-between pb-3.5 border-b border-border-warm/70">
                <div className="flex items-center gap-2 text-text-espresso">
                  <Icon name="tune" className="text-accent-terracotta text-[20px]" />
                  <span className="font-bold text-base">فیلترهای انتخابی</span>
                </div>
                <button className="text-xs text-accent-terracotta hover:text-accent-terracotta-deep font-medium transition-colors flex items-center gap-1" type="button" onClick={clearAll}>
                  <span>پاک کردن همه</span>
                  <Icon name="refresh" className="text-[14px]" />
                </button>
              </div>
              <div className="relative w-full">
                <input
                  className="w-full h-10 pr-9 pl-3 bg-surface-ivory rounded-xl text-xs text-text-espresso placeholder-text-muted outline-none border border-border-warm focus:border-accent-terracotta transition-all shadow-inner"
                  placeholder="جستجو در بین نتایج لباس..."
                  type="text"
                  value={filters.text}
                  onChange={(e) => update({ text: e.target.value })}
                  aria-label="جستجو در بین نتایج"
                />
                <Icon name="search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted text-[17px]" />
              </div>

              <Accordion title="دسته‌بندی لباس" open={open.cat} onToggle={() => setOpen((o) => ({ ...o, cat: !o.cat }))} panelClass="space-y-2 text-xs text-text-espresso/90 pt-1">
                {categoryChoices.map(({ slug, name, count }) => (
                  <label key={slug} className="flex items-center justify-between cursor-pointer group hover:text-accent-terracotta transition-colors py-1">
                    <span className="flex items-center gap-2.5">
                      <input className={CHECKBOX} type="checkbox" checked={filters.categories.includes(slug)} onChange={() => update({ categories: toggleIn(filters.categories, slug) })} />
                      <span className="font-medium">{name}</span>
                    </span>
                    <span className="text-[11px] text-text-muted bg-surface-secondary px-2.5 py-0.5 rounded-full">{count}</span>
                  </label>
                ))}
              </Accordion>

              <Accordion title="رده سنی نوزاد تا کودک" open={open.age} onToggle={() => setOpen((o) => ({ ...o, age: !o.age }))} panelClass="pt-1">
                <div className="flex flex-wrap gap-1.5">
                  {ages.map((a) => (
                    <button key={a.id} className={filters.ages.includes(a.id) ? CHIP_ON_AGE : CHIP_OFF_AGE} type="button" aria-pressed={filters.ages.includes(a.id)} onClick={() => update({ ages: toggleIn(filters.ages, a.id) })}>
                      {a.label}
                    </button>
                  ))}
                </div>
              </Accordion>

              <Accordion title="سایزبندی استاندارد" open={open.size} onToggle={() => setOpen((o) => ({ ...o, size: !o.size }))} panelClass="pt-1">
                <div className="grid grid-cols-5 gap-1.5">
                  {sizes.map((s) => (
                    <button key={s} className={filters.sizes.includes(s) ? CHIP_ON_SIZE : CHIP_OFF_SIZE} type="button" aria-pressed={filters.sizes.includes(s)} onClick={() => update({ sizes: toggleIn(filters.sizes, s) })}>
                      {s}
                    </button>
                  ))}
                </div>
              </Accordion>

              <Accordion title="جنس و بافت پارچه" open={open.fabric} onToggle={() => setOpen((o) => ({ ...o, fabric: !o.fabric }))} panelClass="space-y-2 text-xs text-text-espresso/90 pt-1">
                {fabrics.map((fab) => (
                  <label key={fab.id} className="flex items-center justify-between cursor-pointer group hover:text-accent-terracotta transition-colors py-1">
                    <span className="flex items-center gap-2.5">
                      <input className={CHECKBOX} type="checkbox" checked={filters.fabrics.includes(fab.id)} onChange={() => update({ fabrics: toggleIn(filters.fabrics, fab.id) })} />
                      <span className="font-medium">{fab.label}</span>
                    </span>
                    {fab.id === 'cotton' ? (
                      <span className="text-[11px] text-stock-in font-medium flex items-center gap-0.5 bg-stock-in/10 px-2 py-0.5 rounded-full">
                        <Icon name="eco" className="text-[13px]" />
                        {fab.tag}
                      </span>
                    ) : (
                      <span className="text-[11px] text-text-muted bg-surface-secondary px-2 py-0.5 rounded-full">{fab.tag}</span>
                    )}
                  </label>
                ))}
              </Accordion>

              <Accordion title="رنگ‌های طبیعی و گیاهی" open={open.color} onToggle={() => setOpen((o) => ({ ...o, color: !o.color }))} panelClass="grid grid-cols-2 gap-2 pt-1">
                {tones.map((t) => {
                  const on = filters.tones.includes(t.id)
                  return (
                    <button
                      key={t.id}
                      className={cx(
                        'flex items-center gap-2 p-2 rounded-xl bg-surface-ivory transition-all text-right',
                        on ? 'border-2 border-accent-terracotta' : 'border border-border-warm hover:border-accent-terracotta',
                      )}
                      type="button"
                      aria-pressed={on}
                      onClick={() => update({ tones: toggleIn(filters.tones, t.id) })}
                    >
                      {on ? (
                        <span className="w-4 h-4 rounded-full shadow-inner shrink-0 flex items-center justify-center text-white" style={{ backgroundColor: t.swatch, color: isDark(t.swatch) ? '#fff' : '#38251E' }}>
                          <Icon name="check" className="text-[10px] font-bold" />
                        </span>
                      ) : (
                        <span className="w-4 h-4 rounded-full border border-border-warm shadow-inner shrink-0" style={{ backgroundColor: t.swatch }}></span>
                      )}
                      <span className={cx('text-xs text-text-espresso', on && 'font-bold')}>{t.label}</span>
                    </button>
                  )
                })}
              </Accordion>

              <Accordion title="محدوده قیمت (تومان)" open={open.price} onToggle={() => setOpen((o) => ({ ...o, price: !o.price }))} panelClass="pt-1 space-y-3">
                <div className="relative py-2">
                  <div className="w-full h-1.5 bg-surface-cream rounded-full overflow-hidden">
                    <div className="h-full bg-accent-terracotta rounded-full" style={{ marginRight: `${minPct}%`, marginLeft: `${maxPct}%` }}></div>
                  </div>
                  <div className="absolute top-1/2 -translate-y-1/2 translate-x-1/2 w-4 h-4 bg-accent-terracotta rounded-full shadow-md cursor-pointer border-2 border-surface-ivory pointer-events-none" style={{ right: `${minPct}%` }}></div>
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 bg-accent-terracotta rounded-full shadow-md cursor-pointer border-2 border-surface-ivory pointer-events-none" style={{ left: `${maxPct}%` }}></div>
                  <input
                    type="range"
                    className="dual-range"
                    min={lowest}
                    max={highest}
                    step={PRICE_STEP}
                    value={priceMin}
                    aria-label="حداقل قیمت"
                    onChange={(e) => setMin(Number(e.target.value))}
                  />
                  <input
                    type="range"
                    className="dual-range"
                    min={lowest}
                    max={highest}
                    step={PRICE_STEP}
                    value={priceMax}
                    aria-label="حداکثر قیمت"
                    onChange={(e) => setMax(Number(e.target.value))}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex-1 bg-surface-ivory p-2 rounded-xl text-center border border-border-warm">
                    <span className="text-[10px] text-text-muted block text-right">از:</span>
                    <span className="font-bold text-text-espresso">{formatPrice(priceMin)}</span>
                  </div>
                  <span className="text-text-muted text-xs">تا</span>
                  <div className="flex-1 bg-surface-ivory p-2 rounded-xl text-center border border-border-warm">
                    <span className="text-[10px] text-text-muted block text-right">تا:</span>
                    <span className="font-bold text-text-espresso">{formatPrice(priceMax)}</span>
                  </div>
                </div>
              </Accordion>

              <div className="space-y-2 pt-1">
                <label className="flex items-center justify-between cursor-pointer py-1">
                  <span className="text-xs font-medium text-text-espresso">فقط کالاهای موجود در انبار</span>
                  <input className="w-4 h-4 rounded text-stock-in accent-stock-in focus:ring-0" type="checkbox" checked={filters.inStockOnly} onChange={(e) => update({ inStockOnly: e.target.checked })} />
                </label>
                <label className="flex items-center justify-between cursor-pointer py-1">
                  <span className="text-xs font-medium text-text-espresso">فقط تخفیف‌های ویژه</span>
                  <input className="w-4 h-4 rounded text-accent-terracotta accent-accent-terracotta focus:ring-0" type="checkbox" checked={filters.discountOnly} onChange={(e) => update({ discountOnly: e.target.checked })} />
                </label>
              </div>
              <button
                className="w-full py-2.5 rounded-xl bg-accent-terracotta hover:bg-accent-terracotta-deep text-white font-medium shadow-sm transition-all text-xs"
                type="button"
                onClick={() => document.getElementById('shop-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              >
                اعمال فیلترها ({number} محصول)
              </button>
            </div>
          </aside>

          {/* MAIN CATALOG LISTING SECTION */}
          <div id="shop-results" className="lg:col-span-8 xl:col-span-8.5 flex flex-col gap-5 scroll-mt-40">
            {badges.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 bg-surface-card p-2.5 px-3.5 rounded-2xl border border-border-warm text-xs">
                <span className="text-text-muted font-normal">فیلترهای فعال:</span>
                {badges.map((b) =>
                  b.accent ? (
                    <div key={b.label} className="inline-flex items-center gap-1.5 bg-badge-discount-bg text-badge-discount px-2.5 py-1 rounded-full font-medium border border-badge-discount/10">
                      <span>{b.label}</span>
                      <button className="hover:text-accent-terracotta-deep flex items-center transition-colors" type="button" onClick={b.clear} aria-label={`حذف ${b.label}`}>
                        <Icon name="close" className="text-[13px]" />
                      </button>
                    </div>
                  ) : (
                    <div key={b.label} className="inline-flex items-center gap-1.5 bg-surface-ivory text-text-espresso px-2.5 py-1 rounded-full border border-border-warm/60">
                      <span>{b.label}</span>
                      <button className="hover:text-accent-terracotta flex items-center transition-colors" type="button" onClick={b.clear} aria-label={`حذف ${b.label}`}>
                        <Icon name="close" className="text-[13px]" />
                      </button>
                    </div>
                  ),
                )}
                <button className="text-xs text-accent-terracotta hover:text-accent-terracotta-deep font-semibold underline mr-auto transition-colors" type="button" onClick={clearAll}>
                  پاک کردن همه
                </button>
              </div>
            )}

            {/* MOBILE COMPACT TOOLBAR (lg:hidden) */}
            <div className="lg:hidden flex items-center justify-between gap-2 bg-surface-ivory p-2 rounded-2xl border border-border-warm/80 shadow-xs">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="flex-1 py-2 px-3 rounded-xl bg-accent-terracotta text-on-primary text-xs font-semibold shadow-xs hover:bg-accent-terracotta-deep transition-all flex items-center justify-center gap-1.5"
                  aria-label="فیلترها"
                >
                  <Icon name="tune" className="text-[16px]" />
                  <span>فیلترها</span>
                  {badges.length > 0 && (
                    <span className="w-5 h-5 rounded-full bg-surface-ivory text-accent-terracotta font-bold text-[10px] flex items-center justify-center shadow-xs">
                      {toFa(badges.length)}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setSortDrawerOpen(true)}
                  className="flex-1 py-2 px-3 rounded-xl bg-surface-container hover:bg-surface-sand text-text-espresso text-xs font-semibold border border-border-warm transition-all flex items-center justify-center gap-1.5 truncate"
                  aria-label="مرتب‌سازی"
                >
                  <Icon name="sort" className="text-[16px] text-accent-terracotta shrink-0" />
                  <span className="truncate">{SORTS.find((s) => s.id === sort)?.label ?? 'مرتب‌سازی'}</span>
                </button>
              </div>
              <div className="flex items-center gap-1 shrink-0 border-r border-border-warm/70 pr-2">
                <button
                  className={cx(
                    'w-8 h-8 rounded-lg flex items-center justify-center',
                    view === 'grid' ? 'bg-surface-cream text-text-espresso border border-border-warm' : 'text-text-muted hover:text-text-espresso',
                  )}
                  title="نمایش شبکه‌ای"
                  type="button"
                  aria-pressed={view === 'grid'}
                  onClick={() => setView('grid')}
                >
                  <Icon name="grid_view" className="text-[18px]" />
                </button>
                <button
                  className={cx(
                    'w-8 h-8 rounded-lg flex items-center justify-center',
                    view === 'list' ? 'bg-surface-cream text-text-espresso border border-border-warm' : 'text-text-muted hover:text-text-espresso',
                  )}
                  title="نمایش لیستی"
                  type="button"
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                >
                  <Icon name="view_list" className="text-[18px]" />
                </button>
              </div>
            </div>

            {/* DESKTOP TOOLBAR (lg:flex) */}
            <div className="hidden lg:flex flex-row items-center justify-between gap-3 bg-surface-ivory px-4 py-2.5 rounded-2xl border border-border-warm/80">
              <div className="flex items-center gap-1 overflow-x-auto pb-0 text-xs">
                <div className="flex items-center gap-1 text-text-espresso font-bold shrink-0 ml-1">
                  <Icon name="sort" className="text-[17px] text-accent-terracotta" />
                  <span>مرتب‌سازی:</span>
                </div>
                {SORTS.map((s) => (
                  <button
                    key={s.id}
                    className={
                      sort === s.id
                        ? 'sort-chip px-3 py-1 rounded-full bg-accent-terracotta text-on-primary font-bold shrink-0 transition-all'
                        : 'sort-chip px-3 py-1 rounded-full text-text-muted hover:text-text-espresso shrink-0 transition-colors'
                    }
                    type="button"
                    aria-pressed={sort === s.id}
                    onClick={() => setParam('sort', s.id === 'newest' ? null : s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-end gap-1 shrink-0">
                <button
                  className={cx(
                    'w-8 h-8 rounded-lg flex items-center justify-center',
                    view === 'grid' ? 'bg-surface-cream text-text-espresso border border-border-warm' : 'bg-transparent text-text-muted hover:text-text-espresso hover:bg-surface-cream transition-colors',
                  )}
                  title="نمایش شبکه‌ای"
                  type="button"
                  aria-pressed={view === 'grid'}
                  onClick={() => setView('grid')}
                >
                  <Icon name="grid_view" className="text-[18px]" />
                </button>
                <button
                  className={cx(
                    'w-8 h-8 rounded-lg flex items-center justify-center',
                    view === 'list' ? 'bg-surface-cream text-text-espresso border border-border-warm' : 'bg-transparent text-text-muted hover:text-text-espresso hover:bg-surface-cream transition-colors',
                  )}
                  title="نمایش لیستی"
                  type="button"
                  aria-pressed={view === 'list'}
                  onClick={() => setView('list')}
                >
                  <Icon name="view_list" className="text-[18px]" />
                </button>
              </div>
            </div>

            {/* PRODUCT GRID — 2 columns on mobile (320px - 600px), 2-3 on tablet, 3 on desktop */}
            {list.error ? (
              <ServerAway retry={retry} />
            ) : pageItems.length > 0 || !list.data ? (
              <div aria-busy={list.loading} className={cx('grid', view === 'grid' ? 'grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-3 gap-2.5 sm:gap-4 lg:gap-5' : 'grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-5', list.loading && list.data && 'opacity-60 transition-opacity')}>
                {!list.data && <CardsWaiting n={6} className="aspect-[4/6]" />}
                {pageItems.map((p) => (
                  <ShopProductCard key={p.slug} product={p} />
                ))}
              </div>
            ) : (
              <div className="bg-surface-ivory rounded-2xl border border-border-warm/80 px-6 py-12 text-center flex flex-col items-center gap-3">
                <Icon name="search" className="text-[32px] text-text-muted" />
                <p className="text-sm font-bold text-text-espresso">{filtered ? 'محصولی با فیلترهای انتخابی پیدا نشد' : 'به‌زودی با محصولات تازه برمی‌گردیم.'}</p>
                <button hidden={!filtered} className="text-xs text-accent-terracotta hover:text-accent-terracotta-deep font-semibold underline transition-colors" type="button" onClick={clearAll}>
                  پاک کردن همه
                </button>
              </div>
            )}

            {/* Pagination */}
            {pageCount > 1 && !list.error && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-surface-card px-5 py-3 rounded-2xl border border-border-warm mt-2">
                <button
                  className="w-full sm:w-auto px-4 py-2 bg-surface-ivory hover:bg-surface-cream text-text-espresso text-xs font-medium rounded-xl border border-border-warm/70 transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => setParam('page', String(currentPage - 1))}
                >
                  <Icon name="arrow_forward" className="text-[16px]" />
                  <span>صفحه قبلی</span>
                </button>
                <div className="flex items-center gap-1.5 text-xs">
                  {pages.map((n, i) =>
                    n === '…' ? (
                      <span key={`gap${i}`} className="px-1 text-text-muted">...</span>
                    ) : (
                      <button
                        key={n}
                        className={
                          n === currentPage
                            ? 'w-8 h-8 rounded-xl bg-accent-terracotta text-on-primary font-bold flex items-center justify-center shadow-sm'
                            : 'w-8 h-8 rounded-xl bg-surface-ivory hover:bg-surface-cream text-text-espresso flex items-center justify-center border border-border-warm transition-colors'
                        }
                        type="button"
                        aria-current={n === currentPage ? 'page' : undefined}
                        onClick={() => setParam('page', String(n))}
                      >
                        {toFa(n)}
                      </button>
                    ),
                  )}
                </div>
                <button
                  className="w-full sm:w-auto px-4 py-2 bg-accent-terracotta hover:bg-accent-terracotta-deep text-on-primary text-xs font-medium rounded-xl shadow-sm transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  type="button"
                  disabled={currentPage === pageCount}
                  onClick={() => setParam('page', String(currentPage + 1))}
                >
                  <span>صفحه بعدی</span>
                  <Icon name="arrow_left" className="text-[16px]" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MOBILE FILTER DRAWER */}
      <div className={cx('fixed inset-0 z-50 transition-opacity duration-300 lg:hidden', drawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0')} aria-hidden={!drawerOpen}>
        <div className="absolute inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
        <div
          className={cx(
            'absolute inset-y-0 right-0 w-full max-w-sm bg-surface-ivory shadow-2xl flex flex-col justify-between overflow-hidden transition-transform duration-300',
            drawerOpen ? 'translate-x-0' : 'translate-x-full',
          )}
          style={{ transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)' }}
          role="dialog"
          aria-modal="true"
          aria-label="فیلترهای پیشرفته"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-border-warm bg-surface-card">
            <div className="flex items-center gap-2">
              <Icon name="tune" className="text-accent-terracotta text-[20px]" />
              <span className="font-bold text-base text-text-espresso">فیلترهای پیشرفته</span>
            </div>
            <button className="w-8 h-8 rounded-full bg-surface-container hover:bg-surface-sand flex items-center justify-center text-text-espresso transition-colors" type="button" onClick={() => setDrawerOpen(false)} aria-label="بستن">
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>

          <div className="px-4 py-2.5 bg-surface-secondary/40 border-b border-border-warm/60 flex items-center justify-between text-xs">
            <span className="text-text-muted">{number} محصول مطابق انتخاب شما</span>
            <button className="text-accent-terracotta font-semibold hover:underline" type="button" onClick={clearAll}>پاک کردن همه</button>
          </div>

          {/* Scrollable Filters Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {/* Search in results */}
            <div className="relative w-full">
              <input
                className="w-full h-10 pr-9 pl-3 bg-surface-card rounded-xl text-xs text-text-espresso placeholder-text-muted outline-none border border-border-warm focus:border-accent-terracotta transition-all shadow-inner"
                placeholder="جستجو در بین نتایج لباس..."
                type="text"
                value={filters.text}
                onChange={(e) => update({ text: e.target.value })}
                aria-label="جستجو در بین نتایج"
              />
              <Icon name="search" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted text-[17px]" />
            </div>

            {/* Categories */}
            <Accordion title="دسته‌بندی لباس" open={open.cat} onToggle={() => setOpen((o) => ({ ...o, cat: !o.cat }))} panelClass="space-y-2 text-xs text-text-espresso/90 pt-1">
              {categoryChoices.map(({ slug, name, count }) => (
                <label key={slug} className="flex items-center justify-between cursor-pointer group hover:text-accent-terracotta transition-colors py-1">
                  <span className="flex items-center gap-2.5">
                    <input className={CHECKBOX} type="checkbox" checked={filters.categories.includes(slug)} onChange={() => update({ categories: toggleIn(filters.categories, slug) })} />
                    <span className="font-medium">{name}</span>
                  </span>
                  <span className="text-[11px] text-text-muted bg-surface-secondary px-2.5 py-0.5 rounded-full">{count}</span>
                </label>
              ))}
            </Accordion>

            {/* Age Range */}
            <Accordion title="رده سنی نوزاد تا کودک" open={open.age} onToggle={() => setOpen((o) => ({ ...o, age: !o.age }))} panelClass="pt-1">
              <div className="flex flex-wrap gap-1.5">
                {ages.map((a) => (
                  <button key={a.id} className={filters.ages.includes(a.id) ? CHIP_ON_AGE : CHIP_OFF_AGE} type="button" aria-pressed={filters.ages.includes(a.id)} onClick={() => update({ ages: toggleIn(filters.ages, a.id) })}>
                    {a.label}
                  </button>
                ))}
              </div>
            </Accordion>

            {/* Standard Sizes */}
            <Accordion title="سایزبندی استاندارد" open={open.size} onToggle={() => setOpen((o) => ({ ...o, size: !o.size }))} panelClass="pt-1">
              <div className="grid grid-cols-5 gap-1.5">
                {sizes.map((s) => (
                  <button key={s} className={filters.sizes.includes(s) ? CHIP_ON_SIZE : CHIP_OFF_SIZE} type="button" aria-pressed={filters.sizes.includes(s)} onClick={() => update({ sizes: toggleIn(filters.sizes, s) })}>
                    {s}
                  </button>
                ))}
              </div>
            </Accordion>

            {/* Fabrics */}
            <Accordion title="جنس و بافت پارچه" open={open.fabric} onToggle={() => setOpen((o) => ({ ...o, fabric: !o.fabric }))} panelClass="space-y-2 text-xs text-text-espresso/90 pt-1">
              {fabrics.map((fab) => (
                <label key={fab.id} className="flex items-center justify-between cursor-pointer group hover:text-accent-terracotta transition-colors py-1">
                  <span className="flex items-center gap-2.5">
                    <input className={CHECKBOX} type="checkbox" checked={filters.fabrics.includes(fab.id)} onChange={() => update({ fabrics: toggleIn(filters.fabrics, fab.id) })} />
                    <span className="font-medium">{fab.label}</span>
                  </span>
                  <span className="text-[11px] text-text-muted bg-surface-secondary px-2 py-0.5 rounded-full">{fab.tag}</span>
                </label>
              ))}
            </Accordion>

            {/* Tones / Colors */}
            <Accordion title="رنگ‌های طبیعی و گیاهی" open={open.color} onToggle={() => setOpen((o) => ({ ...o, color: !o.color }))} panelClass="grid grid-cols-2 gap-2 pt-1">
              {tones.map((t) => {
                const on = filters.tones.includes(t.id)
                return (
                  <button
                    key={t.id}
                    className={cx(
                      'flex items-center gap-2 p-2 rounded-xl bg-surface-card transition-all text-right',
                      on ? 'border-2 border-accent-terracotta' : 'border border-border-warm hover:border-accent-terracotta',
                    )}
                    type="button"
                    aria-pressed={on}
                    onClick={() => update({ tones: toggleIn(filters.tones, t.id) })}
                  >
                    {on ? (
                      <span className="w-4 h-4 rounded-full shadow-inner shrink-0 flex items-center justify-center text-white" style={{ backgroundColor: t.swatch, color: isDark(t.swatch) ? '#fff' : '#38251E' }}>
                        <Icon name="check" className="text-[10px] font-bold" />
                      </span>
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-border-warm shadow-inner shrink-0" style={{ backgroundColor: t.swatch }} />
                    )}
                    <span className={cx('text-xs text-text-espresso', on && 'font-bold')}>{t.label}</span>
                  </button>
                )
              })}
            </Accordion>

            {/* Price Range */}
            <Accordion title="محدوده قیمت (تومان)" open={open.price} onToggle={() => setOpen((o) => ({ ...o, price: !o.price }))} panelClass="pt-1 space-y-3">
              <div className="relative py-2">
                <div className="w-full h-1.5 bg-surface-cream rounded-full overflow-hidden">
                  <div className="h-full bg-accent-terracotta rounded-full" style={{ marginRight: `${minPct}%`, marginLeft: `${maxPct}%` }}></div>
                </div>
                <div className="absolute top-1/2 -translate-y-1/2 translate-x-1/2 w-4 h-4 bg-accent-terracotta rounded-full shadow-md cursor-pointer border-2 border-surface-card pointer-events-none" style={{ right: `${minPct}%` }}></div>
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 bg-accent-terracotta rounded-full shadow-md cursor-pointer border-2 border-surface-card pointer-events-none" style={{ left: `${maxPct}%` }}></div>
                <input
                  type="range"
                  className="dual-range"
                  min={lowest}
                  max={highest}
                  step={PRICE_STEP}
                  value={priceMin}
                  aria-label="حداقل قیمت"
                  onChange={(e) => setMin(Number(e.target.value))}
                />
                <input
                  type="range"
                  className="dual-range"
                  min={lowest}
                  max={highest}
                  step={PRICE_STEP}
                  value={priceMax}
                  aria-label="حداکثر قیمت"
                  onChange={(e) => setMax(Number(e.target.value))}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex-1 bg-surface-card p-2 rounded-xl text-center border border-border-warm">
                  <span className="text-[10px] text-text-muted block text-right">از:</span>
                  <span className="font-bold text-text-espresso price-num">{formatPrice(priceMin)}</span>
                </div>
                <span className="text-text-muted text-xs">تا</span>
                <div className="flex-1 bg-surface-card p-2 rounded-xl text-center border border-border-warm">
                  <span className="text-[10px] text-text-muted block text-right">تا:</span>
                  <span className="font-bold text-text-espresso price-num">{formatPrice(priceMax)}</span>
                </div>
              </div>
            </Accordion>

            {/* Quick switches */}
            <div className="space-y-2 pt-1 border-t border-border-warm/60">
              <label className="flex items-center justify-between cursor-pointer py-1">
                <span className="text-xs font-medium text-text-espresso">فقط کالاهای موجود در انبار</span>
                <input className="w-4 h-4 rounded text-stock-in accent-stock-in focus:ring-0" type="checkbox" checked={filters.inStockOnly} onChange={(e) => update({ inStockOnly: e.target.checked })} />
              </label>
              <label className="flex items-center justify-between cursor-pointer py-1">
                <span className="text-xs font-medium text-text-espresso">فقط تخفیف‌های ویژه</span>
                <input className="w-4 h-4 rounded text-accent-terracotta accent-accent-terracotta focus:ring-0" type="checkbox" checked={filters.discountOnly} onChange={(e) => update({ discountOnly: e.target.checked })} />
              </label>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="p-4 border-t border-border-warm bg-surface-card shadow-lg">
            <button
              className="w-full py-3 rounded-xl bg-accent-terracotta hover:bg-accent-terracotta-deep text-white font-bold text-xs shadow-md transition-all"
              type="button"
              onClick={() => {
                setDrawerOpen(false)
                document.getElementById('shop-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
            >
              مشاهده نتایج ({number} محصول)
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE SORT BOTTOM SHEET */}
      <div className={cx('fixed inset-0 z-50 transition-opacity duration-300 lg:hidden', sortDrawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0')} aria-hidden={!sortDrawerOpen}>
        <div className="absolute inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setSortDrawerOpen(false)} aria-hidden="true" />
        <div
          className={cx(
            'absolute inset-x-0 bottom-0 bg-surface-ivory rounded-t-3xl p-5 shadow-2xl transition-transform duration-300 max-h-[80vh] overflow-y-auto',
            sortDrawerOpen ? 'translate-y-0' : 'translate-y-full',
          )}
          role="dialog"
          aria-modal="true"
          aria-label="مرتب‌سازی نتایج"
        >
          <div className="w-10 h-1 bg-border-warm rounded-full mx-auto mb-4" />
          <div className="flex items-center justify-between pb-3 border-b border-border-warm mb-3">
            <div className="flex items-center gap-2">
              <Icon name="sort" className="text-accent-terracotta text-[20px]" />
              <span className="font-bold text-base text-text-espresso">مرتب‌سازی بر اساس</span>
            </div>
            <button className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-text-espresso" type="button" onClick={() => setSortDrawerOpen(false)} aria-label="بستن">
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
          <div className="space-y-1">
            {SORTS.map((s) => {
              const active = sort === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setParam('sort', s.id === 'newest' ? null : s.id)
                    setSortDrawerOpen(false)
                  }}
                  className={cx(
                    'w-full flex items-center justify-between p-3 rounded-xl text-xs transition-colors text-right',
                    active ? 'bg-surface-container text-accent-terracotta font-bold border border-accent-terracotta/30' : 'text-text-espresso hover:bg-surface-container/60',
                  )}
                >
                  <span>{s.label}</span>
                  {active && <Icon name="check" className="text-[16px] text-accent-terracotta" />}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </main>
  )
}
