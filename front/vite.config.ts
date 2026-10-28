import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import fs from 'node:fs'
import path from 'node:path'

function getBackendApiToken(): string {
  const envFiles = [
    path.resolve(__dirname, '../back/.env.local'),
    path.resolve(__dirname, '../back/.env'),
  ]
  for (const f of envFiles) {
    if (fs.existsSync(f)) {
      const match = fs.readFileSync(f, 'utf8').match(/^\s*PMI_API_TOKEN\s*=\s*(.*?)\s*$/m)
      if (match && match[1]) return match[1].trim()
    }
  }
  return ''
}

/**
 * Built-in secure proxy middleware for Parsimap Geocoding in dev mode.
 * Protects PMI_API_TOKEN on the server side without exposing it to client bundles.
 */
function parsimapDevProxyPlugin() {
  return {
    name: 'parsimap-dev-proxy',
    configureServer(server: any) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        if (!req.url?.startsWith('/api/parsimap/geocode/')) return next()

        const token = getBackendApiToken()
        const reqUrl = new URL(req.url, 'http://127.0.0.1:5173')

        // 1. Reverse Geocoding
        if (reqUrl.pathname === '/api/parsimap/geocode/reverse') {
          const lat = reqUrl.searchParams.get('lat')
          const lng = reqUrl.searchParams.get('lng')
          if (!lat || !lng) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'ERROR', message: 'Missing lat or lng' }))
            return
          }
          if (!token) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'ERROR', message: 'PMI_API_TOKEN not configured in back/.env' }))
            return
          }

          try {
            const url = `https://api.parsimap.ir/geocode/reverse?key=${encodeURIComponent(token)}&location=${lng},${lat}&local_address=true&approx_address=true&subdivision=true&plate=true`
            const upstream = await fetch(url)
            const data: any = await upstream.json()
            if (upstream.ok && data?.status === 'OK') {
              res.statusCode = 200
              res.setHeader('Content-Type', 'application/json')
              res.end(
                JSON.stringify({
                  status: 'OK',
                  address: data.address || '',
                  localAddress: data.local_address || data.approximate_address || '',
                  province: data.subdivisions?.ostan?.title || data.subdivision_prefix || '',
                  city:
                    data.subdivisions?.shahr?.title ||
                    data.subdivisions?.shahrestan?.title ||
                    data.subdivision_prefix ||
                    '',
                  district: data.district || '',
                  plate: data.plate || '',
                }),
              )
            } else {
              res.statusCode = upstream.status
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ status: 'ERROR', upstream: data }))
            }
          } catch (err: any) {
            res.statusCode = 502
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'ERROR', message: err.message }))
          }
          return
        }

        // 2. Forward Geocoding / Search
        if (reqUrl.pathname === '/api/parsimap/geocode/forward') {
          const q = reqUrl.searchParams.get('q') || reqUrl.searchParams.get('query') || ''
          if (!q.trim()) {
            res.statusCode = 200
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'OK', results: [] }))
            return
          }
          if (!token) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'ERROR', message: 'PMI_API_TOKEN not configured in back/.env' }))
            return
          }

          try {
            const url = `https://api.parsimap.ir/geocode/forward?key=${encodeURIComponent(token)}&search_text=${encodeURIComponent(q.trim())}`
            const upstream = await fetch(url)
            const data: any = await upstream.json()
            if (upstream.ok && Array.isArray(data?.results)) {
              res.statusCode = 200
              res.setHeader('Content-Type', 'application/json')
              res.end(
                JSON.stringify({
                  status: 'OK',
                  results: data.results
                    .map((item: any) => ({
                      title: item.geo_location?.title || item.title || '',
                      description: item.description || '',
                      category: item.geo_location?.category || '',
                      lat: item.geo_location?.center?.lat ?? item.lat,
                      lng: item.geo_location?.center?.lng ?? item.lng,
                    }))
                    .filter((r: any) => r.lat && r.lng),
                }),
              )
            } else {
              res.statusCode = upstream.status
              res.setHeader('Content-Type', 'application/json')
              res.end(JSON.stringify({ status: 'ERROR', upstream: data }))
            }
          } catch (err: any) {
            res.statusCode = 502
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'ERROR', message: err.message }))
          }
          return
        }

        next()
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), parsimapDevProxyPlugin()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
})
