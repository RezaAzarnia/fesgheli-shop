import { useEffect, useRef, useState } from 'react'
import { Icon } from '../common/Icon'
import {
  loadParsimapEngine,
  getParsimapStyleUrl,
  reverseGeocodeParsimap,
  IRANIAN_CITIES_COORDS,
  NOTABLE_IRANIAN_PLACES,
  type ParsimapReverseResult,
} from '../../lib/parsimap'
import { cx } from '../../lib/format'

export interface ParsimapLocationPickerProps {
  lat?: number
  lng?: number
  initialProvince?: string
  initialCity?: string
  onChange?: (result: {
    lat: number
    lng: number
    province?: string
    city?: string
    address?: string
  }) => void
  onConfirm?: () => void
  height?: number | string
  className?: string
  readOnly?: boolean
  showSearch?: boolean
  showConfirmButton?: boolean
}

export function ParsimapLocationPicker({
  lat = 35.6892,
  lng = 51.389,
  initialProvince = 'تهران',
  initialCity = 'تهران',
  onChange,
  onConfirm,
  height = 280,
  className = '',
  readOnly = false,
  showSearch = true,
  showConfirmButton = true,
}: ParsimapLocationPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<any>(null)
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number }>({ lat, lng })
  const [isMapLoaded, setIsMapLoaded] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isResolvingAddress, setIsResolvingAddress] = useState(false)
  const [reverseResult, setReverseResult] = useState<ParsimapReverseResult | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [suggestions, setSuggestions] = useState<typeof NOTABLE_IRANIAN_PLACES>([])
  const [isLocating, setIsLocating] = useState(false)
  const [isConfirmed, setIsConfirmed] = useState(false)
  const initialCenterRef = useRef({ lat, lng })

  // Track coordinates changes from parent (e.g. selecting different saved address)
  useEffect(() => {
    if (lat && lng) {
      setCurrentCoords((prev) => {
        if (prev.lat !== lat || prev.lng !== lng) {
          if (mapInstanceRef.current && isMapLoaded) {
            mapInstanceRef.current.flyTo({ center: [lng, lat], zoom: 15, essential: true })
          }
          return { lat, lng }
        }
        return prev
      })
    }
  }, [lat, lng, isMapLoaded])

  // Debounced reverse geocode whenever coordinates settle
  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      if (!active) return
      setIsResolvingAddress(true)
      try {
        const res = await reverseGeocodeParsimap(currentCoords.lat, currentCoords.lng)
        if (active) {
          setReverseResult(res)
          setIsResolvingAddress(false)
        }
      } catch {
        if (active) setIsResolvingAddress(false)
      }
    }, 400)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [currentCoords.lat, currentCoords.lng])

  // Initialize Mapbox GL instance with Parsimap style
  useEffect(() => {
    let isDisposed = false
    const center = initialCenterRef.current

    loadParsimapEngine()
      .then((mapboxgl) => {
        if (isDisposed || !mapContainerRef.current) return

        const styleUrl = getParsimapStyleUrl()
        if (!styleUrl) {
          setLoadError('کلید دسترسی نقشه پارسی‌مپ (VITE_PMI_MAP_TOKEN) در فایل .env پیکربندی نشده است.')
          return
        }

        try {
          const map = new mapboxgl.Map({
            container: mapContainerRef.current,
            style: styleUrl,
            center: [center.lng, center.lat],
            zoom: 14,
            attributionControl: false,
          })

          mapInstanceRef.current = map

          map.on('load', () => {
            if (!isDisposed) {
              setIsMapLoaded(true)
              map.resize()
            }
          })

          if (!readOnly) {
            map.on('move', () => {
              const c = map.getCenter()
              setCurrentCoords({ lat: c.lat, lng: c.lng })
              setIsConfirmed(false)
            })

            map.on('moveend', () => {
              const c = map.getCenter()
              const updated = { lat: c.lat, lng: c.lng }
              setCurrentCoords(updated)
            })
          }
        } catch (err: any) {
          console.warn('Parsimap Mapbox initialization error:', err)
          setLoadError('امکان بارگذاری نقشه تعاملی فراهم نشد.')
        }
      })
      .catch((err) => {
        console.warn('Parsimap CDN load error:', err)
        setLoadError('خطا در بارگذاری سرویس نقشه پارسی‌مپ.')
      })

    return () => {
      isDisposed = true
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove()
        } catch {
          // ignore cleanup errors
        }
        mapInstanceRef.current = null
      }
    }
  }, [readOnly])

  // Search input autocomplete logic
  const handleSearchChange = (query: string) => {
    setSearchQuery(query)
    const trimmed = query.trim().toLowerCase()
    if (trimmed.length < 2) {
      setSuggestions([])
      return
    }

    const matches = NOTABLE_IRANIAN_PLACES.filter(
      (p) => p.title.toLowerCase().includes(trimmed) || p.subtitle.toLowerCase().includes(trimmed),
    ).slice(0, 5)

    // Also match cities from coords list
    const cityMatches = IRANIAN_CITIES_COORDS.filter(
      (c) => c.city.toLowerCase().includes(trimmed) || c.province.toLowerCase().includes(trimmed),
    )
      .slice(0, 3)
      .map((c) => ({
        title: `${c.city} (${c.province})`,
        subtitle: `مرکز شهر ${c.city}`,
        lat: c.lat,
        lng: c.lng,
      }))

    setSuggestions([...matches, ...cityMatches])
  }

  const handleSelectSuggestion = (place: { title: string; lat: number; lng: number }) => {
    setSearchQuery(place.title)
    setSuggestions([])
    setCurrentCoords({ lat: place.lat, lng: place.lng })
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo({ center: [place.lng, place.lat], zoom: 15, duration: 1200 })
    }
  }

  // Geolocation button
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      alert('مرورگر شما از تعیین موقعیت جغرافیایی پشتیبانی نمی‌کند.')
      return
    }
    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false)
        const myLat = pos.coords.latitude
        const myLng = pos.coords.longitude
        setCurrentCoords({ lat: myLat, lng: myLng })
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo({ center: [myLng, myLat], zoom: 16, duration: 1500 })
        }
      },
      () => {
        setIsLocating(false)
        // Fall back gracefully to city center if denied
        const cityMatch = IRANIAN_CITIES_COORDS.find((c) => c.city === initialCity)
        if (cityMatch && mapInstanceRef.current) {
          mapInstanceRef.current.flyTo({ center: [cityMatch.lng, cityMatch.lat], zoom: 14 })
        }
      },
      { timeout: 7000, enableHighAccuracy: true },
    )
  }

  // Zoom controls
  const handleZoom = (delta: number) => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setZoom(mapInstanceRef.current.getZoom() + delta)
    }
  }

  // Confirm selection
  const handleConfirm = () => {
    setIsConfirmed(true)
    onChange?.({
      lat: currentCoords.lat,
      lng: currentCoords.lng,
      province: reverseResult?.province || initialProvince,
      city: reverseResult?.city || initialCity,
      address: reverseResult?.address,
    })
    onConfirm?.()
  }

  return (
    <div
      className={cx(
        'parsimap-location-picker rounded-2xl border border-brand-border bg-brand-card overflow-hidden shadow-sm flex flex-col',
        className,
      )}
    >
      {/* Top Bar with Search & Locate */}
      {showSearch && !readOnly && (
        <div className="p-2 sm:p-2.5 bg-surface-container-low border-b border-brand-border flex flex-wrap gap-2 items-center justify-between z-20 relative">
          <div className="relative flex-1 min-w-[190px]">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="جستجوی نام محله، خیابان یا میدان..."
              className="w-full bg-brand-card border border-brand-border focus:border-brand-terracotta rounded-lg py-1.5 pr-8 pl-3 text-xs text-brand-dark outline-none transition-colors"
              aria-label="جستجوی موقعیت روی نقشه پارسی‌مپ"
            />
            <Icon name="search" className="absolute right-2.5 top-2 text-brand-muted text-sm pointer-events-none" />

            {/* Suggestions dropdown */}
            {suggestions.length > 0 && (
              <div className="absolute top-full right-0 left-0 mt-1 bg-brand-card border border-brand-border rounded-xl shadow-lg z-30 max-h-48 overflow-y-auto divide-y divide-brand-border/40">
                {suggestions.map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="w-full text-right px-3 py-2 text-xs hover:bg-brand-sand transition-colors flex items-center justify-between"
                  >
                    <div>
                      <span className="font-semibold text-brand-dark block">{s.title}</span>
                      <span className="text-[10px] text-brand-muted block">{s.subtitle}</span>
                    </div>
                    <Icon name="north_west" className="text-xs text-brand-muted" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={isLocating}
            className="inline-flex items-center gap-1.5 bg-brand-sand hover:bg-brand-border/60 text-brand-dark px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 disabled:opacity-50"
            title="تعیین موقعیت فعلی با GPS"
          >
            <Icon
              name="my_location"
              className={cx('text-sm text-brand-terracotta', isLocating && 'animate-spin')}
            />
            <span className="hidden sm:inline">{isLocating ? 'در حال دریافت موقعیت...' : 'موقعیت فعلی من'}</span>
          </button>
        </div>
      )}

      {/* Map Interactive Viewport */}
      <div className="relative w-full overflow-hidden" style={{ height }}>
        {/* Mapbox Canvas Container */}
        <div ref={mapContainerRef} className="w-full h-full" />

        {/* Center Pin Indicator (Animated) */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 -translate-y-4">
          <div className="flex flex-col items-center">
            <div className="w-9 h-9 rounded-full bg-brand-terracotta text-white flex items-center justify-center shadow-lg shadow-brand-terracotta/40 animate-bounce ring-2 ring-white">
              <Icon name="location_on" fill className="text-xl" />
            </div>
            <div className="w-3.5 h-1.5 bg-black/25 rounded-full blur-[1px] mt-0.5"></div>
          </div>
        </div>

        {/* Parsimap Brand Badge & Zoom Controls */}
        <div className="absolute top-2 right-2 bg-brand-card/90 backdrop-blur-sm border border-brand-border px-2 py-0.5 rounded-md text-[10px] font-medium text-brand-muted z-10 flex items-center gap-1 shadow-sm">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-sage"></span>
          <span>نقشه پارسی‌مپ (Parsimap Streets)</span>
        </div>

        {/* Zoom Buttons */}
        {!readOnly && (
          <div className="absolute bottom-3 left-3 bg-brand-card/95 backdrop-blur-sm rounded-lg border border-brand-border shadow-sm flex flex-col z-10 overflow-hidden">
            <button
              type="button"
              onClick={() => handleZoom(1)}
              className="p-1.5 hover:bg-brand-sand text-brand-dark border-b border-brand-border transition-colors"
              title="بزرگ‌نمایی"
              aria-label="بزرگ‌نمایی"
            >
              <Icon name="add" className="text-sm" />
            </button>
            <button
              type="button"
              onClick={() => handleZoom(-1)}
              className="p-1.5 hover:bg-brand-sand text-brand-dark transition-colors"
              title="کوچک‌نمایی"
              aria-label="کوچک‌نمایی"
            >
              <Icon name="remove" className="text-sm" />
            </button>
          </div>
        )}

        {/* Coordinates readout overlay */}
        <div className="absolute bottom-3 right-3 bg-brand-card/95 backdrop-blur-sm border border-brand-border px-2.5 py-1 rounded-full text-[10px] text-brand-dark shadow-sm flex items-center gap-1.5 z-10 font-mono dir-ltr">
          <span className="text-brand-terracotta font-semibold">📍</span>
          <span>
            {currentCoords.lat.toFixed(4)}, {currentCoords.lng.toFixed(4)}
          </span>
        </div>

        {/* Fallback Notice if CDN is unavailable */}
        {loadError && (
          <div className="absolute inset-0 bg-brand-card/90 backdrop-blur-md flex flex-col items-center justify-center p-4 text-center z-20">
            <Icon name="map" className="text-3xl text-brand-muted mb-2" />
            <p className="text-xs text-brand-dark font-medium">{loadError}</p>
            <p className="text-[11px] text-brand-muted mt-1">
              موقعیت جغرافیایی پیش‌فرض ({initialCity}) ثبت گردید.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Status & Address Resolution Bar */}
      <div className="p-3 bg-surface-container-low border-t border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-start sm:items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-brand-sage animate-ping shrink-0 mt-1 sm:mt-0"></span>
          <div className="min-w-0">
            {isResolvingAddress ? (
              <span className="text-brand-muted text-[11px]">در حال استعلام نشانی از سرویس پارسی‌مپ...</span>
            ) : (
              <p className="text-brand-dark text-xs font-medium truncate">
                {reverseResult?.address || `موقعیت انتخابی در ${initialProvince}، ${initialCity}`}
              </p>
            )}
            <span className="text-[10px] text-brand-muted block">
              برای جابجایی دقیق پلاک، نقشه را با انگشت یا ماوس حرکت دهید.
            </span>
          </div>
        </div>

        {showConfirmButton && !readOnly && (
          <button
            type="button"
            onClick={handleConfirm}
            className={cx(
              'px-4 py-2 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center justify-center gap-1.5 shadow-sm',
              isConfirmed
                ? 'bg-stock-sage text-white'
                : 'bg-brand-terracotta hover:bg-brand-terracotta-hover text-white active:scale-95',
            )}
          >
            <Icon name={isConfirmed ? 'check' : 'check_circle'} className="text-sm" />
            <span>{isConfirmed ? 'موقعیت تأیید شد ✓' : 'تأیید موقعیت روی نقشه'}</span>
          </button>
        )}
      </div>
    </div>
  )
}
