/**
 * Parsimap (پارسی‌مپ) Integration Client
 * Official Iranian map vector styles, tiles and reverse geocoding services.
 * Documented at: https://docs.parsimap.ir/
 */

export interface ParsimapReverseResult {
  status: 'OK' | 'ERROR' | 'FALLBACK'
  address: string
  localAddress?: string
  province?: string
  city?: string
  district?: string
  plate?: string
}

export interface CityCoordinate {
  province: string
  city: string
  lat: number
  lng: number
  zoom: number
}

// Major Iranian cities and provinces coordinates
export const IRANIAN_CITIES_COORDS: CityCoordinate[] = [
  { province: 'تهران', city: 'تهران', lat: 35.6892, lng: 51.389, zoom: 12 },
  { province: 'تهران', city: 'تجریش', lat: 35.805, lng: 51.428, zoom: 14 },
  { province: 'تهران', city: 'شهر ری', lat: 35.594, lng: 51.438, zoom: 13 },
  { province: 'تهران', city: 'لواسان', lat: 35.819, lng: 51.631, zoom: 13 },
  { province: 'اصفهان', city: 'اصفهان', lat: 32.6546, lng: 51.668, zoom: 12 },
  { province: 'اصفهان', city: 'کاشان', lat: 33.985, lng: 51.436, zoom: 13 },
  { province: 'اصفهان', city: 'نجف‌آباد', lat: 32.634, lng: 51.366, zoom: 13 },
  { province: 'فارس', city: 'شیراز', lat: 29.5918, lng: 52.5837, zoom: 12 },
  { province: 'فارس', city: 'مرودشت', lat: 29.874, lng: 52.802, zoom: 13 },
  { province: 'فارس', city: 'کازرون', lat: 29.619, lng: 51.654, zoom: 13 },
  { province: 'خراسان رضوی', city: 'مشهد', lat: 36.2972, lng: 59.6067, zoom: 12 },
  { province: 'خراسان رضوی', city: 'نیشابور', lat: 36.213, lng: 58.795, zoom: 13 },
  { province: 'خراسان رضوی', city: 'سبزوار', lat: 36.216, lng: 57.676, zoom: 13 },
  { province: 'البرز', city: 'کرج', lat: 35.84, lng: 50.9391, zoom: 12 },
  { province: 'البرز', city: 'فردیس', lat: 35.723, lng: 50.982, zoom: 13 },
  { province: 'البرز', city: 'نظرآباد', lat: 35.952, lng: 50.606, zoom: 13 },
  { province: 'آذربایجان شرقی', city: 'تبریز', lat: 38.08, lng: 46.2919, zoom: 12 },
  { province: 'گیلان', city: 'رشت', lat: 37.2809, lng: 49.5924, zoom: 13 },
  { province: 'مازندران', city: 'ساری', lat: 36.5659, lng: 53.0586, zoom: 13 },
  { province: 'یزد', city: 'یزد', lat: 31.8974, lng: 54.3569, zoom: 13 },
  { province: 'قم', city: 'قم', lat: 34.6399, lng: 50.8759, zoom: 13 },
  { province: 'خوزستان', city: 'اهواز', lat: 31.3183, lng: 48.6706, zoom: 12 },
]

// Well-known neighborhoods in Tehran and other metropolitan hubs for instant Persian search
export const NOTABLE_IRANIAN_PLACES: { title: string; subtitle: string; lat: number; lng: number }[] = [
  { title: 'سعادت‌آباد', subtitle: 'تهران، منطقه ۲', lat: 35.783, lng: 51.373 },
  { title: 'ونک و میدان ونک', subtitle: 'تهران، منطقه ۳', lat: 35.7575, lng: 51.41 },
  { title: 'تجریش و میدان قدس', subtitle: 'تهران، منطقه ۱', lat: 35.805, lng: 51.428 },
  { title: 'نیاوران', subtitle: 'تهران، منطقه ۱', lat: 35.822, lng: 51.472 },
  { title: 'شهرک غرب', subtitle: 'تهران، منطقه ۲', lat: 35.753, lng: 51.365 },
  { title: 'پاسداران', subtitle: 'تهران، منطقه ۴', lat: 35.768, lng: 51.464 },
  { title: 'تهرانپارس', subtitle: 'تهران، منطقه ۴ و ۸', lat: 35.733, lng: 51.536 },
  { title: 'صادقیه (آریاشهر)', subtitle: 'تهران، منطقه ۲', lat: 35.72, lng: 51.335 },
  { title: 'انقلاب و ولیعصر', subtitle: 'تهران، مرکز شهر', lat: 35.7008, lng: 51.4055 },
  { title: 'پونک', subtitle: 'تهران، منطقه ۵', lat: 35.763, lng: 51.338 },
  { title: 'میدان آزادی', subtitle: 'تهران، منطقه ۹', lat: 35.6997, lng: 51.338 },
  { title: 'میدان نقش‌جهان', subtitle: 'اصفهان، مرکز', lat: 32.6577, lng: 51.6775 },
  { title: 'چهارباغ عباسی', subtitle: 'اصفهان', lat: 32.653, lng: 51.666 },
  { title: 'خیابان زند و ارم', subtitle: 'شیراز', lat: 29.627, lng: 52.525 },
  { title: 'بلوار سجاد', subtitle: 'مشهد', lat: 36.315, lng: 59.544 },
  { title: 'احمدآباد', subtitle: 'مشهد', lat: 36.299, lng: 59.578 },
  { title: 'عظیمیه', subtitle: 'کرج', lat: 35.845, lng: 51.01 },
  { title: 'جهانشهر', subtitle: 'کرج', lat: 35.83, lng: 50.985 },
  { title: 'مهرشهر', subtitle: 'کرج', lat: 35.795, lng: 50.915 },
]

export function getParsimapMapToken(): string {
  const envToken = import.meta.env.VITE_PMI_MAP_TOKEN
  return envToken && envToken.trim().length > 0 ? envToken.trim() : ''
}

export function getParsimapStyleUrl(): string {
  const token = getParsimapMapToken()
  if (!token) return ''
  return `https://api.parsimap.ir/styles/parsimap-streets-v11?key=${encodeURIComponent(token)}`
}

let loaderPromise: Promise<any> | null = null

/**
 * Loads the official Parsimap Mapbox GL JS engine and RTL language plugin from the official Parsimap CDN.
 */
export function loadParsimapEngine(): Promise<any> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser environment required'))

  const win = window as any
  if (win.mapboxgl) {
    return Promise.resolve(win.mapboxgl)
  }

  if (loaderPromise) return loaderPromise

  loaderPromise = new Promise((resolve, reject) => {
    // 1. Ensure Parsimap Mapbox GL CSS
    const cssId = 'parsimap-mapbox-gl-css'
    if (!document.getElementById(cssId)) {
      const link = document.createElement('link')
      link.id = cssId
      link.rel = 'stylesheet'
      link.href = 'https://cdn.parsimap.ir/third-party/mapbox-gl-js/v1.13.0/mapbox-gl.css'
      document.head.appendChild(link)
    }

    // 2. Load Mapbox GL JS script
    const scriptId = 'parsimap-mapbox-gl-js'
    const existing = document.getElementById(scriptId) as HTMLScriptElement | null

    const onScriptLoaded = () => {
      const mapboxgl = win.mapboxgl
      if (!mapboxgl) {
        reject(new Error('Parsimap Mapbox GL engine failed to initialize'))
        return
      }

      // Configure RTL plugin according to Parsimap documentation
      try {
        if (typeof mapboxgl.setRTLTextPlugin === 'function') {
          mapboxgl.setRTLTextPlugin(
            'https://cdn.parsimap.ir/third-party/mapbox-gl-js/plugins/mapbox-gl-rtl-text/v0.2.3/mapbox-gl-rtl-text.js',
            null,
            true, // lazy loading
          )
        }
      } catch {
        // Plugin might already be configured
      }

      resolve(mapboxgl)
    }

    if (existing) {
      if (win.mapboxgl) {
        onScriptLoaded()
      } else {
        existing.addEventListener('load', onScriptLoaded)
        existing.addEventListener('error', reject)
      }
      return
    }

    const script = document.createElement('script')
    script.id = scriptId
    script.src = 'https://cdn.parsimap.ir/third-party/mapbox-gl-js/v1.13.0/mapbox-gl.js'
    script.async = true
    script.onload = onScriptLoaded
    script.onerror = (err) => reject(new Error('Could not load Parsimap Mapbox GL bundle from CDN: ' + String(err)))
    document.head.appendChild(script)
  })

  return loaderPromise
}

export interface ParsimapSearchResult {
  title: string
  description: string
  category?: string
  lat: number
  lng: number
}

/**
 * Searches Iranian locations and addresses using the secure backend proxy.
 */
export async function forwardGeocodeParsimap(query: string): Promise<ParsimapSearchResult[]> {
  if (!query || query.trim().length < 2) return []

  try {
    const res = await fetch(`/api/parsimap/geocode/forward?q=${encodeURIComponent(query.trim())}`)
    if (res.ok) {
      const data = await res.json()
      if (data && data.status === 'OK' && Array.isArray(data.results)) {
        return data.results
      }
    }
  } catch {
    // Network failure
  }

  // Fallback to local noteworthy places
  const lower = query.trim().toLowerCase()
  return NOTABLE_IRANIAN_PLACES.filter(
    (p) => p.title.toLowerCase().includes(lower) || p.subtitle.toLowerCase().includes(lower),
  ).map((p) => ({
    title: p.title,
    description: p.subtitle,
    lat: p.lat,
    lng: p.lng,
  }))
}

/**
 * Reverse geocodes coordinates (lat, lng) to an Iranian postal address via the secure backend proxy.
 */
export async function reverseGeocodeParsimap(lat: number, lng: number): Promise<ParsimapReverseResult> {
  const url = `/api/parsimap/geocode/reverse?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`

  try {
    const res = await fetch(url)
    if (res.ok) {
      const data = await res.json()
      if (data && data.status === 'OK' && data.address) {
        return {
          status: 'OK',
          address: data.address,
          localAddress: data.localAddress,
          province: data.province,
          city: data.city,
          district: data.district,
          plate: data.plate,
        }
      }
    }
  } catch {
    // Network or server issue
  }

  // Honest fallback to registered Iranian city coordinates
  const nearest = findNearestCity(lat, lng)
  return {
    status: 'FALLBACK',
    address: '',
    localAddress: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    province: nearest.province,
    city: nearest.city,
  }
}

/**
 * Determines closest registered city to geographic coordinates.
 */
export function findNearestCity(lat: number, lng: number): CityCoordinate {
  let minDistance = Infinity
  let closest = IRANIAN_CITIES_COORDS[0]

  for (const c of IRANIAN_CITIES_COORDS) {
    const dLat = c.lat - lat
    const dLng = c.lng - lng
    const d = dLat * dLat + dLng * dLng
    if (d < minDistance) {
      minDistance = d
      closest = c
    }
  }

  return closest
}
