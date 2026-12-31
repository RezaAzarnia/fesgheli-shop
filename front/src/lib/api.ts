import { useCallback, useEffect, useState } from 'react'

/** The public answers of the server (apps/api/src/shop/shop.dto.ts), only what the storefront uses. Prices are rials, as text. */
export type Named = { slug: string; name: string }
export type Stock = 'IN_STOCK' | 'LOW' | 'OUT'
export type ColorDto = { code: string; name: string; hex: string }
export type PictureDto = { altText: string | null; color: string | null; width: number; height: number; sources: { width: number; url: string }[] }
export type CardDto = Named & {
  subtitle: string | null
  priceIrr: string
  compareAtIrr: string | null
  severalPrices: boolean
  stock: Stock
  pictures: PictureDto[]
  publishedAt: string
}
export type FacetsDto = {
  categories: (Named & { count: number })[]
  genders: { gender: string; count: number }[]
  ages: { age: string; count: number }[]
  sizes: { label: string; count: number }[]
  colors: { family: string; hex: string; count: number }[]
  attributes: { group: string; code: string; label: string; count: number }[]
  minPriceIrr: string | null
  maxPriceIrr: string | null
}
export type ListDto = { items: CardDto[]; total: number; facets: FacetsDto | null }
export type CategoryDto = Named & { productCount: number }
export type TopCategoryDto = CategoryDto & { children: CategoryDto[] }
export type VariantDto = { id: string; color: string; size: string; priceIrr: string; compareAtIrr: string | null; stock: Stock }
export type ProductDto = Named & {
  subtitle: string | null
  description: string | null
  path: Named[]
  attributes: { group: string; code: string; label: string }[]
  specs: { label: string; value: string }[]
  colors: ColorDto[]
  sizes: { label: string }[]
  variants: VariantDto[]
  pictures: PictureDto[]
  sizeGuide: { name: string; columns: string[]; rows: string[][]; note: string | null } | null
  publishedAt: string
}

export type ShopPoint = { icon: 'leaf' | 'sewing' | 'colour' | 'exchange' | 'delivery' | 'shield' | 'support' | 'gift'; title: string; text: string }
export type ShopFaq = { question: string; answer: string }
export type ShopBanner = { title: string; subtitle?: string | null; imageUrl: string; linkTo: string }
export type ShopTextsDto = Record<'announcement' | 'heroBadge' | 'heroText' | 'productNote' | 'footerAbout' | 'phone' | 'phoneHours' | 'email' | 'instagram', string | null> & { telegram?: string | null; shippingTerms?: string | null; returnTerms?: string | null; seoTitle?: string | null; seoDescription?: string | null; benefits: ShopPoint[]; services: ShopPoint[]; faqs?: ShopFaq[]; banners?: ShopBanner[] }

/** status 0: no usable answer at all (no connection, too slow, or something that is not from the API). */
export class ApiError extends Error {
  readonly status: number
  /** Retry-After of a 429, or 0. */
  readonly waitSeconds: number
  /** The answer of the API itself: its code, and what belongs to it. */
  readonly body: Record<string, unknown>
  constructor(status: number, waitSeconds = 0, body: Record<string, unknown> = {}) {
    super(`the server answered ${status}`)
    this.status = status
    this.waitSeconds = waitSeconds
    this.body = body
  }
  get code(): string {
    return String(this.body.code ?? '')
  }
}

const TIMEOUT_MS = 10_000

/** Many phones share one address, so the server may ask one of them to wait a few seconds. That is waited for once; the page keeps loading meanwhile. */
export async function api<T>(path: string, signal?: AbortSignal): Promise<T> {
  try {
    return await ask<T>(path, signal)
  } catch (e) {
    const wait = e instanceof ApiError && e.status === 429 ? e.waitSeconds : 0
    if (!wait || wait > 10) throw e
    await new Promise<void>((go) => {
      const timer = window.setTimeout(go, wait * 1000 + Math.random() * 500) // not all at the same moment
      signal?.addEventListener('abort', () => { window.clearTimeout(timer); go() })
    })
    return ask<T>(path, signal)
  }
}

async function ask<T>(path: string, signal?: AbortSignal): Promise<T> {
  const stop = new AbortController()
  const abort = () => stop.abort()
  const timer = window.setTimeout(abort, TIMEOUT_MS)
  if (signal?.aborted) abort()
  signal?.addEventListener('abort', abort)
  try {
    const res = await fetch(`/api/v1${path}`, { signal: stop.signal, headers: { Accept: 'application/json' }, credentials: 'omit' })
    if (!res.ok) throw new ApiError(res.status, Number(res.headers.get('retry-after')) || 0)
    return (await res.json()) as T
  } catch (e) {
    throw e instanceof ApiError ? e : new ApiError(0)
  } finally {
    window.clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export type Answer<T> = {
  /** Of this question, or of the one before it while the new answer is on its way. */
  data: T | null
  error: ApiError | null
  loading: boolean
  retry: () => void
}

/** Asks when the path changes; null asks nothing. An answer that comes too late for an older question is dropped. */
export function useApi<T>(path: string | null): Answer<T> {
  const [state, setState] = useState<{ key: string | null; data: T | null; error: ApiError | null }>({ key: null, data: null, error: null })
  const [turn, setTurn] = useState(0)
  const key = path === null ? null : `${turn} ${path}`
  useEffect(() => {
    if (path === null || key === null) return
    const stop = new AbortController()
    api<T>(path, stop.signal).then(
      (data) => !stop.signal.aborted && setState({ key, data, error: null }),
      (error: ApiError) => !stop.signal.aborted && setState({ key, data: null, error }),
    )
    return () => stop.abort()
  }, [path, key])
  const retry = useCallback(() => setTurn((n) => n + 1), [])
  const loading = key !== null && state.key !== key
  return { data: path === null ? null : state.data, error: loading || path === null ? null : state.error, loading, retry }
}

/** One tap on «try again» asks again for everything of the page that failed. */
export function retryFailed(...answers: Pick<Answer<unknown>, 'error' | 'retry'>[]) {
  for (const a of answers) if (a.error) a.retry()
}
