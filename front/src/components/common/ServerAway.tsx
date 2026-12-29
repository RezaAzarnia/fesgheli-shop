import { Icon } from './Icon'

/** In the place of goods that could not be had. Never the not-found page and never an empty shop: it is our fault and it passes. */
export function ServerAway({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="bg-surface-ivory rounded-2xl border border-border-warm/80 px-6 py-12 text-center flex flex-col items-center gap-3 w-full">
      <Icon name="refresh" className="text-[32px] text-text-muted" />
      <p className="text-sm font-bold text-text-espresso">ارتباط با فروشگاه برقرار نشد</p>
      <p className="text-xs text-text-muted">اتصال اینترنت را بررسی کنید و چند لحظه‌ی دیگر دوباره تلاش کنید.</p>
      <button className="px-6 py-2.5 rounded-full bg-accent-terracotta hover:bg-accent-terracotta-deep text-white text-xs font-bold transition-colors" type="button" onClick={retry}>
        تلاش دوباره
      </button>
    </div>
  )
}

/** The whole page, for one that cannot show anything without its goods. */
export function ServerAwayPage({ retry }: { retry: () => void }) {
  return (
    <main className="main-trim w-full bg-bg-canvas min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-xl w-full">
        <ServerAway retry={retry} />
      </div>
    </main>
  )
}

/** Quiet boxes where the cards will be, so the page does not jump. */
export function CardsWaiting({ n, className }: { n: number; className: string }) {
  return Array.from({ length: n }, (_, i) => <div key={i} aria-hidden="true" className={`rounded-2xl bg-surface-sand/60 animate-pulse ${className}`} />)
}

/** The server answered, and nothing is published yet. */
export function NoGoods() {
  return <p className="col-span-full text-center py-space-xl font-body-sm text-body-sm text-text-cocoa">به‌زودی با محصولات تازه برمی‌گردیم.</p>
}
