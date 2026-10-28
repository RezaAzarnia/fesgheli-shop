import { useState } from 'react'
import { Icon } from '../common/Icon'
import { ParsimapLocationModal } from './ParsimapLocationModal'
import { cx } from '../../lib/format'

export interface ParsimapLocationPickerProps {
  lat?: number
  lng?: number
  initialProvince?: string
  initialCity?: string
  address?: string
  onChange?: (result: {
    lat: number
    lng: number
    province?: string
    city?: string
    address?: string
    neighborhood?: string
    plate?: string
  }) => void
  onConfirm?: () => void
  className?: string
  readOnly?: boolean
  heading?: string
  subheading?: string
  height?: number | string
  showConfirmButton?: boolean
}

export function ParsimapLocationPicker({
  lat,
  lng,
  initialProvince = 'تهران',
  initialCity = 'تهران',
  address,
  onChange,
  onConfirm,
  className = '',
  readOnly = false,
  heading = 'موقعیت تحویل روی نقشه',
  subheading = 'جهت تحویل سریع‌تر و بدون خطای سفیر فروشگاه',
}: ParsimapLocationPickerProps) {
  const [modalOpen, setModalOpen] = useState(false)
  const [localLocation, setLocalLocation] = useState<{
    lat: number
    lng: number
    address?: string
    city?: string
    province?: string
    neighborhood?: string
    plate?: string
  } | null>(null)

  const confirmedLocation =
    localLocation ??
    (lat && lng ? { lat, lng, address, city: initialCity, province: initialProvince } : null)

  const handleModalConfirm = (res: {
    lat: number
    lng: number
    province?: string
    city?: string
    address?: string
    neighborhood?: string
    plate?: string
  }) => {
    setLocalLocation(res)
    onChange?.(res)
    onConfirm?.()
  }

  const hasConfirmed = Boolean(confirmedLocation?.lat && confirmedLocation?.lng)

  return (
    <div className={cx('parsimap-location-section flex flex-col gap-2', className)}>
      {/* Section Header */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-text-espresso flex items-center gap-1.5">
          <Icon name="pin_drop" className="text-base text-accent-terracotta" />
          <span>{heading}</span>
        </span>
        <span className="text-[11px] text-text-muted hidden sm:inline">{subheading}</span>
      </div>

      {/* Compact Location Card (Approx. 130–160px height) */}
      <div className="min-h-[135px] max-h-[165px] rounded-2xl border border-border-warm bg-surface-card p-4 shadow-xs flex flex-col justify-between overflow-hidden relative transition-all">
        {hasConfirmed && confirmedLocation ? (
          /* Confirmed State */
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-stock-sage shrink-0" />
                <span className="text-xs font-bold text-text-espresso">موقعیت روی نقشه تأیید شد</span>
                <span className="bg-stock-sage/15 text-stock-sage text-[10px] font-bold px-2 py-0.5 rounded-full">
                  ثبت گردید ✓
                </span>
              </div>
              <div className="text-[11px] font-mono dir-ltr text-text-muted bg-surface-secondary/60 px-2 py-0.5 rounded-md">
                {confirmedLocation.lat.toFixed(4)}, {confirmedLocation.lng.toFixed(4)}
              </div>
            </div>

            <div className="my-1.5 min-w-0">
              <p className="text-xs text-text-roasted font-medium line-clamp-2 leading-relaxed">
                {confirmedLocation.address || address || (
                  <span className="text-text-muted">
                    مختصات دقیق جهت تحویل سفیر در {confirmedLocation.province || initialProvince}،{' '}
                    {confirmedLocation.city || initialCity} ثبت شده است.
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border-warm/60">
              <span className="text-[11px] text-text-muted flex items-center gap-1">
                <Icon name="verified" className="text-sm text-stock-sage" />
                <span>نقشه اختصاصی پارسی‌مپ</span>
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-surface-secondary hover:bg-surface-sand text-accent-terracotta border border-border-warm transition-colors"
                >
                  <Icon name="edit_location" className="text-sm" />
                  <span>تغییر موقعیت روی نقشه</span>
                </button>
              )}
            </div>
          </>
        ) : (
          /* Unconfirmed / Initial State (Clean, non-misleading, no fake map preview) */
          <>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent-terracotta/10 text-accent-terracotta flex items-center justify-center shrink-0 mt-0.5">
                <Icon name="add_location_alt" className="text-xl" />
              </div>
              <div>
                <span className="text-xs font-bold text-text-espresso block">
                  موقعیت مکانی تحویل سفارش
                </span>
                <p className="text-[11px] text-text-muted leading-relaxed mt-0.5">
                  برای تحویل سریع‌تر و بدون نیاز به تماس سفیر، نقطه دقیق آدرس خود را روی نقشه انتخاب فرمایید.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-border-warm/60 mt-1">
              <span className="text-[11px] text-text-muted flex items-center gap-1">
                <Icon name="map" className="text-xs text-text-muted" />
                <span>سرویس نقشه پارسی‌مپ (Parsimap)</span>
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => setModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-accent-terracotta hover:bg-accent-terracotta-deep text-white shadow-xs transition-all active:scale-95"
                >
                  <Icon name="pin_drop" className="text-sm" />
                  <span>انتخاب موقعیت روی نقشه</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Large Location Selection Modal */}
      <ParsimapLocationModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initialLat={confirmedLocation?.lat ?? lat ?? 35.6892}
        initialLng={confirmedLocation?.lng ?? lng ?? 51.389}
        initialProvince={confirmedLocation?.province ?? initialProvince}
        initialCity={confirmedLocation?.city ?? initialCity}
        initialAddress={confirmedLocation?.address ?? address}
        onConfirm={handleModalConfirm}
      />
    </div>
  )
}
