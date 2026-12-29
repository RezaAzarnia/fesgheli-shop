import { Link } from 'react-router'
import { Icon } from '../common/Icon'
import { From } from './From'
import { useShop } from '../../context/shop'
import { cx, formatPrice, formatPercent, toFa } from '../../lib/format'
import type { Card } from '../../types'

const CARD_SIZES = '(min-width: 1024px) 25vw, 50vw'

/** ui/index — «ورودی‌های تازه کالکشن» card (4:5 image, discount/new pill, quick-buy bag). */
export function NewArrivalCard({ product }: { product: Card }) {
  const { isWished, toggleWish, quickAdd } = useShop()
  const wished = isWished(product.slug)
  const href = `/product/${product.slug}`
  return (
    <div className="group bg-surface-ivory rounded-2xl p-space-xs sm:p-space-sm flex flex-col shadow-sm hover:shadow-md transition-all duration-300">
      <div className="relative w-full aspect-[4/5] rounded-xl overflow-hidden bg-surface-sand mb-space-xs">
        <Link to={href} className="block w-full h-full">
          <img className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" alt={product.name} src={product.image} srcSet={product.srcSet} sizes={CARD_SIZES} />
        </Link>
        {product.discount ? (
          <div className="absolute top-2 right-2 bg-badge-discount-bg text-badge-discount font-caption text-caption px-2 py-0.5 rounded-full font-bold">{formatPercent(product.discount)}</div>
        ) : product.isNew ? (
          <div className="absolute top-2 right-2 bg-stock-sage-bg text-stock-sage font-caption text-caption px-2 py-0.5 rounded-full font-bold">جدید</div>
        ) : null}
        <button
          type="button"
          onClick={() => toggleWish(product.slug)}
          className={cx(
            'absolute top-2 left-2 w-8 h-8 rounded-full bg-surface-ivory/80 backdrop-blur-sm hover:text-accent-terracotta-deep flex items-center justify-center transition-colors',
            wished ? 'text-accent-terracotta-deep' : 'text-text-cocoa',
          )}
          title="افزودن به علاقه‌مندی"
          aria-pressed={wished}
        >
          <Icon name="favorite" fill={wished} className="text-[18px]" />
        </button>
      </div>
      <div className="flex flex-col flex-grow justify-between gap-space-xs">
        <div>
          <span className="font-caption text-caption text-text-cocoa">{product.caption}</span>
          <h3 className="font-title-card text-title-card text-text-espresso line-clamp-1 group-hover:text-accent-terracotta transition-colors">
            <Link to={href}>{product.name}</Link>
          </h3>
        </div>
        <div className="flex items-center justify-between pt-space-xs">
          <div className="flex flex-col">
            {product.compareAt && <span className="font-caption text-caption text-text-cocoa line-through">{formatPrice(product.compareAt)}</span>}
            <div className="flex items-baseline gap-1">
              {product.from && <From />}
              <span className="font-price-card text-price-card text-accent-terracotta">{formatPrice(product.price)}</span>
              <span className="font-caption text-caption text-text-roasted">تومان</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => quickAdd(product.slug)}
            className="w-8 h-8 rounded-full bg-surface-container hover:bg-accent-terracotta-deep hover:text-on-primary text-text-espresso flex items-center justify-center transition-colors"
            title="خرید سریع"
          >
            <Icon name="shopping_bag" className="text-[18px]" />
          </button>
        </div>
      </div>
    </div>
  )
}

/** ui/index — «برگزیده‌های خانواده فسقلی» card (square image, rating or discount pill, «خرید» button). */
export function CuratedCard({ product }: { product: Card }) {
  const { isWished, toggleWish, quickAdd } = useShop()
  const wished = isWished(product.slug)
  const href = `/product/${product.slug}`
  return (
    <div className="bg-surface-ivory rounded-2xl p-space-sm flex flex-col shadow-sm hover:shadow-md transition-all duration-300">
      <div className="relative w-full aspect-square rounded-xl overflow-hidden bg-surface-sand mb-space-xs">
        <Link to={href} className="block w-full h-full">
          <img className="w-full h-full object-cover" alt={product.name} src={product.image} srcSet={product.srcSet} sizes={CARD_SIZES} />
        </Link>
        {product.discount ? (
          <div className="absolute top-2 right-2 bg-badge-discount-bg text-badge-discount font-caption text-caption px-2 py-0.5 rounded-full font-bold">{formatPercent(product.discount)}</div>
        ) : product.rating ? (
          <div className="absolute top-2 right-2 bg-surface-ivory/90 backdrop-blur-sm px-2 py-0.5 rounded-full flex items-center gap-1 text-accent-caramel font-caption text-caption">
            <Icon name="star" fill className="text-[14px]" />
            <span>{toFa(product.rating.toFixed(1))}</span>
          </div>
        ) : null}
        <button
          type="button"
          onClick={() => toggleWish(product.slug)}
          className={cx(
            'absolute top-2 left-2 w-7 h-7 rounded-full bg-surface-ivory/80 hover:text-accent-terracotta flex items-center justify-center',
            wished ? 'text-accent-terracotta' : 'text-text-cocoa',
          )}
          aria-label="افزودن به علاقه‌مندی"
          aria-pressed={wished}
        >
          <Icon name="favorite" fill={wished} className="text-[16px]" />
        </button>
      </div>
      <span className="font-caption text-caption text-text-cocoa">{product.caption}</span>
      <h4 className="font-title-card text-title-card text-text-espresso truncate">
        <Link to={href}>{product.name}</Link>
      </h4>
      <div className="flex items-center justify-between pt-space-xs mt-auto">
        {product.compareAt ? (
          <div className="flex flex-col">
            <span className="font-caption text-caption text-text-cocoa line-through">{formatPrice(product.compareAt)}</span>
            <div className="flex items-baseline gap-1">
              {product.from && <From />}
              <span className="font-price-card text-price-card text-accent-terracotta">{formatPrice(product.price)}</span>
              <span className="font-caption text-caption text-text-roasted">تومان</span>
            </div>
          </div>
        ) : (
          <div className="flex items-baseline gap-1">
            {product.from && <From />}
            <span className="font-price-card text-price-card text-accent-terracotta">{formatPrice(product.price)}</span>
            <span className="font-caption text-caption text-text-roasted">تومان</span>
          </div>
        )}
        <button
          type="button"
          onClick={() => quickAdd(product.slug)}
          className="px-space-sm py-1 rounded-full bg-surface-container hover:bg-accent-terracotta-deep hover:text-on-primary text-text-espresso font-label-sm text-label-sm transition-colors flex items-center gap-1"
        >
          <Icon name="add" className="text-[16px]" />
          <span>خرید</span>
        </button>
      </div>
    </div>
  )
}
