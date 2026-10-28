import { useEffect, useRef, useState } from 'react'
import { Icon } from '../common/Icon'
import { Modal } from '../common/Modal'
import {
  loadParsimapEngine,
  getParsimapStyleUrl,
  getParsimapMapToken,
  reverseGeocodeParsimap,
  forwardGeocodeParsimap,
  IRANIAN_CITIES_COORDS,
  type ParsimapReverseResult,
  type ParsimapSearchResult,
} from '../../lib/parsimap'

export interface ParsimapLocationModalProps {
  open: boolean
  onClose: () => void
  initialLat?: number
  initialLng?: number
  initialProvince?: string
  initialCity?: string
  initialAddress?: string
  onConfirm: (result: {
    lat: number
    lng: number
    province?: string
    city?: string
    address?: string
    neighborhood?: string
    plate?: string
  }) => void
}

function ParsimapLocationModalContent({
  onClose,
  initialLat = 35.6892,
  initialLng = 51.389,
  initialProvince = 'تهران',
  initialCity = 'تهران',
  initialAddress = '',
  onConfirm,
}: Omit<ParsimapLocationModalProps, 'open'>) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = useRef<any>(null)

  // Working coordinates inside the modal
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({
    lat: initialLat,
    lng: initialLng,
  })
  const [isMapLoaded, setIsMapLoaded] = useState(false)
  const [isUnauthorized, setIsUnauthorized] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isResolvingAddress, setIsResolvingAddress] = useState(false)
  const [reverseResult, setReverseResult] = useState<ParsimapReverseResult | null>(() =>
    initialAddress
      ? {
          status: 'OK',
          address: initialAddress,
          city: initialCity,
          province: initialProvince,
        }
      : null,
  )
  const [searchQuery, setSearchQuery] = useState('')
  const [suggestions, setSuggestions] = useState<ParsimapSearchResult[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [isLocating, setIsLocating] = useState(false)

  // Debounced reverse geocoding on movement end
  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      if (!active) return
      setIsResolvingAddress(true)
      try {
        const res = await reverseGeocodeParsimap(coords.lat, coords.lng)
        if (active) {
          setReverseResult(res)
          setIsResolvingAddress(false)
        }
      } catch {
        if (active) setIsResolvingAddress(false)
      }
    }, 450)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [coords.lat, coords.lng])

  // Initialize Mapbox GL when container is ready
  useEffect(() => {
    let isDisposed = false

    loadParsimapEngine()
      .then((mapboxgl) => {
        if (isDisposed || !mapContainerRef.current) return

        const token = getParsimapMapToken()
        const styleUrl = getParsimapStyleUrl()

        if (!token || !styleUrl) {
          setIsUnauthorized(true)
          setLoadError('کلید دسترسی نقشه پارسی‌مپ (VITE_PMI_MAP_TOKEN) تنظیم نشده است.')
          return
        }

        try {
          const map = new mapboxgl.Map({
            container: mapContainerRef.current,
            style: styleUrl,
            center: [initialLng, initialLat],
            zoom: 14.5,
            attributionControl: true, // Required by Parsimap copyright policy
            transformRequest: (url: string) => {
              if (url.includes('api.parsimap.ir') && url.includes('key=undefined')) {
                return {
                  url: url.replace('key=undefined', `key=${encodeURIComponent(token)}`),
                }
              }
              return { url }
            },
          })

          mapInstanceRef.current = map

          map.on('load', () => {
            if (!isDisposed) {
              setIsMapLoaded(true)
              setTimeout(() => {
                if (!isDisposed && mapInstanceRef.current) {
                  mapInstanceRef.current.resize()
                }
              }, 150)
            }
          })

          // Listen for tile or style authorization errors
          map.on('error', (e: any) => {
            const msg = String(e?.error?.message || e?.error || '')
            const status = e?.error?.status
            if (status === 401 || msg.includes('401') || msg.includes('Unauthorized')) {
              if (!isDisposed) setIsUnauthorized(true)
            }
          })

          // Center pin model: map moves beneath the fixed center pin
          map.on('move', () => {
            const center = map.getCenter()
            setCoords({ lat: center.lat, lng: center.lng })
          })

          map.on('moveend', () => {
            const center = map.getCenter()
            setCoords({ lat: center.lat, lng: center.lng })
          })
        } catch (err: any) {
          console.warn('Parsimap Mapbox initialization error:', err)
          setLoadError('خطا در اجرای موتور نقشه تعاملی.')
        }
      })
      .catch((err) => {
        console.warn('Parsimap CDN load error:', err)
        setLoadError('امکان بارگذاری کتابخانه نقشه پارسی‌مپ از CDN فراهم نشد.')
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
  }, [initialLat, initialLng])

  // Debounced live Persian search (Forward Geocoding via backend proxy)
  useEffect(() => {
    const trimmed = searchQuery.trim()
    if (trimmed.length < 2) return

    let active = true
    const timer = setTimeout(async () => {
      try {
        const results = await forwardGeocodeParsimap(trimmed)
        if (active) {
          setSuggestions(results)
          setIsSearching(false)
        }
      } catch {
        if (active) setIsSearching(false)
      }
    }, 350)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [searchQuery])

  const handleSearchChange = (query: string) => {
    setSearchQuery(query)
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setSuggestions([])
      setIsSearching(false)
    } else {
      setIsSearching(true)
    }
  }

  // Select search suggestion
  const handleSelectSuggestion = (place: ParsimapSearchResult) => {
    setSearchQuery(place.description ? `${place.title} (${place.description})` : place.title)
    setSuggestions([])
    setCoords({ lat: place.lat, lng: place.lng })
    if (mapInstanceRef.current) {
      mapInstanceRef.current.flyTo({
        center: [place.lng, place.lat],
        zoom: 15.5,
        essential: true,
      })
    }
  }

  // Locating current user GPS
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      alert('مرورگر شما از موقعیت‌یابی پشتیبانی نمی‌کند.')
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false)
        const newCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }
        setCoords(newCoords)
        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo({
            center: [newCoords.lng, newCoords.lat],
            zoom: 16,
            essential: true,
          })
        }
      },
      (err) => {
        setIsLocating(false)
        console.warn('Geolocation denied or failed:', err)
        alert('امکان دریافت موقعیت فعلی میسر نشد. لطفاً دسترسی موقعیت مکانی مرورگر را بررسی فرمایید.')
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  // Zoom controls
  const handleZoom = (delta: number) => {
    if (mapInstanceRef.current) {
      const current = mapInstanceRef.current.getZoom()
      mapInstanceRef.current.easeTo({ zoom: current + delta })
    }
  }

  // Quick switch to province capital
  const handleCityJump = (city: string) => {
    const found = IRANIAN_CITIES_COORDS.find((c) => c.city === city || c.province === city)
    if (found && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo({
        center: [found.lng, found.lat],
        zoom: found.zoom,
        essential: true,
      })
    }
  }

  // Confirm selection with rich geographic metadata
  const handleConfirm = () => {
    onConfirm({
      lat: coords.lat,
      lng: coords.lng,
      province: reverseResult?.province || initialProvince,
      city: reverseResult?.city || initialCity,
      address: reverseResult?.address || undefined,
      neighborhood: reverseResult?.localAddress || reverseResult?.district || undefined,
      plate: reverseResult?.plate || undefined,
    })
    onClose()
  }

  return (
    <div className="bg-surface-card rounded-2xl md:rounded-3xl border border-border-warm shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden relative">
      {/* Modal Header */}
      <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-border-warm flex items-center justify-between bg-surface-card shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-accent-terracotta/15 text-accent-terracotta flex items-center justify-center">
            <Icon name="location_on" fill className="text-lg" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-text-espresso">انتخاب موقعیت تحویل</h2>
            <span className="text-[11px] text-text-muted hidden sm:block">
              نقشه را جابجا کنید تا نشانگر دقیقاً روی محل تحویل قرار گیرد
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-surface-container hover:bg-surface-sand text-text-espresso flex items-center justify-center transition-colors"
        >
          <Icon name="close" className="text-lg" />
        </button>
      </div>

      {/* Location Search & Locate Bar */}
      <div className="p-2.5 sm:p-3 bg-surface-container-low border-b border-border-warm flex flex-wrap gap-2 items-center justify-between relative z-20 shrink-0">
        <div className="relative flex-1 min-w-[200px]">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="جستجوی محله، میدان یا خیابان در سراسر ایران..."
            className="w-full bg-surface-card border border-border-warm focus:border-accent-terracotta rounded-xl py-2 pr-9 pl-3 text-xs text-text-espresso outline-none transition-colors"
            aria-label="جستجوی موقعیت روی نقشه"
          />
          <Icon
            name={isSearching ? 'progress_activity' : 'search'}
            className={`absolute right-3 top-2.5 text-text-muted text-sm pointer-events-none ${isSearching ? 'animate-spin text-accent-terracotta' : ''}`}
          />

          {/* Suggestions dropdown */}
          {suggestions.length > 0 && (
            <div className="absolute top-full right-0 left-0 mt-1 bg-surface-card border border-border-warm rounded-xl shadow-lg z-30 max-h-48 overflow-y-auto divide-y divide-border-warm/50">
              {suggestions.map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSelectSuggestion(s)}
                  className="w-full text-right px-3.5 py-2 text-xs hover:bg-surface-sand transition-colors flex items-center justify-between"
                >
                  <div>
                    <span className="font-semibold text-text-espresso block">{s.title}</span>
                    <span className="text-[10px] text-text-muted block">{s.description}</span>
                  </div>
                  <Icon name="north_west" className="text-xs text-text-muted" />
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLocateMe}
          disabled={isLocating}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-surface-card hover:bg-surface-sand text-text-espresso border border-border-warm transition-colors"
          title="موقعیت فعلی من"
        >
          <Icon
            name="my_location"
            className={isLocating ? 'animate-spin text-accent-terracotta' : 'text-accent-terracotta'}
          />
          <span className="hidden sm:inline">موقعیت من</span>
        </button>

        {/* Major Cities Quick Links */}
        <div className="hidden lg:flex items-center gap-1 text-[11px] text-text-muted">
          <span>پرش به:</span>
          {['تهران', 'مشهد', 'اصفهان', 'شیراز', 'تبریز'].map((cityName) => (
            <button
              key={cityName}
              type="button"
              onClick={() => handleCityJump(cityName)}
              className="px-2 py-0.5 rounded-md hover:bg-surface-sand text-text-espresso text-[11px] transition-colors"
            >
              {cityName}
            </button>
          ))}
        </div>
      </div>

      {/* Map Viewport Area */}
      <div className="relative w-full flex-1 min-h-[340px] sm:min-h-[420px] lg:min-h-[460px] overflow-hidden bg-surface-secondary/40">
        {/* Mapbox Canvas */}
        <div ref={mapContainerRef} className="w-full h-full absolute inset-0" />

        {/* Loading state before map is ready */}
        {!isMapLoaded && !loadError && !isUnauthorized && (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-secondary/60 backdrop-blur-xs z-5 pointer-events-none">
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <span className="w-4 h-4 border-2 border-accent-terracotta border-t-transparent rounded-full animate-spin" />
              <span>در حال بارگذاری نقشه پارسی‌مپ...</span>
            </div>
          </div>
        )}

        {/* Central Fixed Pin (Map moves beneath this pin) */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 -translate-y-4">
          <div className="flex flex-col items-center">
            <div className="w-10 h-10 rounded-full bg-accent-terracotta text-white flex items-center justify-center shadow-lg shadow-accent-terracotta/40 animate-bounce ring-4 ring-white/90">
              <Icon name="location_on" fill className="text-2xl" />
            </div>
            <div className="w-4 h-1.5 bg-black/30 rounded-full blur-[1px] mt-0.5" />
          </div>
        </div>

        {/* Parsimap Brand Badge */}
        <div className="absolute top-3 right-3 bg-surface-card/90 backdrop-blur-md border border-border-warm px-2.5 py-1 rounded-lg text-[10px] font-medium text-text-espresso z-10 flex items-center gap-1.5 shadow-sm">
          <span className="w-2 h-2 rounded-full bg-stock-sage animate-pulse" />
          <span>سرویس نقشه پارسی‌مپ (Parsimap Streets)</span>
        </div>

        {/* Zoom Buttons */}
        <div className="absolute bottom-4 left-4 bg-surface-card/95 backdrop-blur-md rounded-xl border border-border-warm shadow-md flex flex-col z-10 overflow-hidden">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            className="p-2 hover:bg-surface-sand text-text-espresso border-b border-border-warm transition-colors"
            title="بزرگ‌نمایی"
            aria-label="بزرگ‌نمایی"
          >
            <Icon name="add" className="text-base" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            className="p-2 hover:bg-surface-sand text-text-espresso transition-colors"
            title="کوچک‌نمایی"
            aria-label="کوچک‌نمایی"
          >
            <Icon name="remove" className="text-base" />
          </button>
        </div>

        {/* Coordinates Readout */}
        <div className="absolute bottom-4 right-4 bg-surface-card/95 backdrop-blur-md border border-border-warm px-3 py-1 rounded-full text-[11px] text-text-espresso shadow-sm flex items-center gap-1.5 z-10 font-mono dir-ltr">
          <span className="text-accent-terracotta">📍</span>
          <span>
            {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
          </span>
        </div>

        {/* Honest Service Status / Error Notice if Unauthorized */}
        {(isUnauthorized || loadError) && (
          <div className="absolute top-3 left-3 right-3 sm:right-auto sm:max-w-md bg-amber-500/10 border border-amber-600/30 text-amber-950 dark:text-amber-100 backdrop-blur-md p-3 rounded-xl text-xs z-15 shadow-sm flex items-start gap-2.5">
            <Icon name="info" className="text-amber-600 text-lg shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block mb-0.5">وضعیت سرویس نقشه پارسی‌مپ:</span>
              <span className="text-[11px] text-text-muted leading-relaxed block">
                {loadError ||
                  'برای بارگذاری کامل تایل‌های وکتوری خیابان‌ها، نیاز به تنظیم کلید معتبر پارسی‌مپ (VITE_PMI_MAP_TOKEN) است. مختصات جغرافیایی به صورت دقیق محاسبه و ثبت می‌گردد.'}
              </span>
              <a
                href="https://account.parsimap.ir/token-registration"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] text-accent-terracotta hover:underline font-semibold inline-flex items-center gap-1 mt-1"
              >
                <span>دریافت توکن از پنل پارسی‌مپ</span>
                <Icon name="open_in_new" className="text-[12px]" />
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Modal Footer: Address preview and Confirm action */}
      <div className="p-3 sm:p-4 bg-surface-card border-t border-border-warm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Icon name="home_pin" className="text-accent-terracotta text-sm shrink-0" />
            <span className="text-xs font-bold text-text-espresso truncate">
              {isResolvingAddress ? (
                <span className="text-text-muted font-normal animate-pulse">
                  در حال استعلام نشانی از سرویس پارسی‌مپ...
                </span>
              ) : reverseResult?.address ? (
                <span>{reverseResult.address}</span>
              ) : (
                <span className="text-text-muted font-normal">
                  موقعیت انتخاب‌شده: ({coords.lat.toFixed(4)}, {coords.lng.toFixed(4)})
                </span>
              )}
            </span>
          </div>
          <p className="text-[11px] text-text-muted mt-0.5">
            {reverseResult?.address
              ? 'نشانی با موفقیت از نقشه شناسایی شد.'
              : 'مختصات جغرافیایی ثبت شد. در صورت عدم تطابق نام معبر، نشانی دقیق پستی را در فرم تکمیل نمایید.'}
          </p>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-text-espresso hover:bg-surface-sand transition-colors"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-5 py-2.5 rounded-xl text-xs font-bold bg-accent-terracotta hover:bg-accent-terracotta-deep text-white transition-all shadow-sm active:scale-95 flex items-center gap-1.5"
          >
            <Icon name="check_circle" className="text-sm" />
            <span>تأیید موقعیت</span>
          </button>
        </div>
      </div>
    </div>
  )
}

export function ParsimapLocationModal(props: ParsimapLocationModalProps) {
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      overlayClassName="bg-black/65 backdrop-blur-sm p-2 sm:p-4 md:p-6"
      label="انتخاب موقعیت تحویل روی نقشه"
    >
      {props.open && <ParsimapLocationModalContent {...props} />}
    </Modal>
  )
}
