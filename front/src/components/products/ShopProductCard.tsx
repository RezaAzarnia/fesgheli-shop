import { Link } from 'react-router'
import { Icon } from '../common/Icon'
import { useShop } from '../../context/shop'
import { cx, formatPrice, formatPercent } from '../../lib/format'
import type { Product } from '../../types'

/** Product card of the approved shop grid (ui/_7). */
export function ShopProductCard({ product }: { product: Product }) {
  const { isWished, toggleWish } = useShop()
  const wished = isWished(product.slug)
  const href = `/product/${product.slug}`
  const sizeCta = product.shopCta === 'size'

  return (
    <div className="group relative flex flex-col justify-between bg-surface-ivory rounded-2xl p-3 shadow-sm hover:shadow-[0_8px_24px_rgba(56,37,30,0.06)] transition-all duration-300 border border-border-warm/70">
      <div>
        <div className="relative w-full aspect-[4/5] rounded-xl overflow-hidden bg-surface-sand mb-3">
          <Link to={href} className="block w-full h-full">
            <img alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" src={product.image} />
          </Link>
          <button
            className={cx(
              'absolute top-2.5 left-2.5 w-8 h-8 rounded-full bg-surface-card/85 hover:bg-surface-card hover:text-accent-terracotta flex items-center justify-center transition-colors shadow-sm backdrop-blur-sm',
              wished ? 'text-accent-terracotta' : 'text-text-muted',
            )}
            title="علاقه‌مندی"
            type="button"
            aria-pressed={wished}
            onClick={() => toggleWish(product.slug)}
          >
            <Icon name="favorite" fill={wished} className="text-[18px]" />
          </button>
          {product.discount ? (
            <span className="absolute top-2.5 right-2.5 bg-badge-discount-bg text-badge-discount font-semibold text-xs px-2.5 py-0.5 rounded-full border border-badge-discount/10">
              {formatPercent(product.discount)} تخفیف
            </span>
          ) : null}
        </div>
        <h3 className="font-medium text-[15px] leading-snug text-text-espresso group-hover:text-accent-terracotta min-h-[44px] transition-colors">
          <Link to={href}>{product.name}</Link>
        </h3>
      </div>
      <div className="pt-3 mt-1 border-t border-border-warm/60 flex items-center justify-between gap-2">
        <div className="flex flex-col">
          <div className="flex items-baseline gap-1">
            <span className="text-[17px] font-bold text-accent-terracotta">{formatPrice(product.price)}</span>
            <span className="text-[11px] text-text-roasted font-medium">تومان</span>
          </div>
          {product.compareAt ? (
            <span className="text-xs text-text-muted line-through">{formatPrice(product.compareAt)} تومان</span>
          ) : (
            <span className="text-xs text-text-muted opacity-0">بدون تخفیف</span>
          )}
        </div>
        <Link
          className="py-2 px-3 rounded-xl bg-surface-container hover:bg-accent-terracotta text-text-espresso hover:text-white border border-border-warm hover:border-accent-terracotta transition-all duration-200 inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 group/btn"
          to={href}
        >
          <Icon name={sizeCta ? 'straighten' : 'visibility'} className="text-[16px] text-text-muted group-hover/btn:text-white transition-colors" />
          <span>{sizeCta ? 'انتخاب سایز' : 'مشاهده جزئیات'}</span>
        </Link>
      </div>
    </div>
  )
}
