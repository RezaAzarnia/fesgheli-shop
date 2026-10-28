import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import fs from 'node:fs'
import path from 'node:path'

function getNeshanServiceKey(): string {
  if (process.env.NESHAN_SERVICE_API_KEY) return process.env.NESHAN_SERVICE_API_KEY.trim()
  const envFiles = [
    path.resolve(import.meta.dirname, '../back/.env.local'),
    path.resolve(import.meta.dirname, '../back/.env'),
  ]
  for (const f of envFiles) {
    if (fs.existsSync(f)) {
      const match = fs.readFileSync(f, 'utf8').match(/^[ \t]*NESHAN_SERVICE_API_KEY[ \t]*=[ \t]*([^\r\n#]*)/m)
      if (match && match[1] && match[1].trim()) return match[1].trim()
    }
  }
  return ''
}

/**
 * Built-in secure proxy middleware for Neshan Maps Platform Geocoding in dev mode.
 * Protects NESHAN_SERVICE_API_KEY on the server side without exposing it to client bundles.
 */
function neshanDevProxyPlugin() {
  return {
    name: 'neshan-dev-proxy',
    configureServer(server: any) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        const isNeshan = req.url?.startsWith('/api/neshan/geocode/')
        const isLegacyParsimap = req.url?.startsWith('/api/parsimap/geocode/')
        if (!isNeshan && !isLegacyParsimap) return next()

        const neshanKey = getNeshanServiceKey()
        const reqUrl = new URL(req.url, 'http://127.0.0.1:5173')

        // 1. Neshan Reverse Geocoding (v5)
        if (reqUrl.pathname === '/api/neshan/geocode/reverse' || reqUrl.pathname === '/api/parsimap/geocode/reverse') {
          const lat = reqUrl.searchParams.get('lat')
          const lng = reqUrl.searchParams.get('lng')
          if (!lat || !lng) {
            res.statusCode = 400
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'ERROR', message: 'Missing lat or lng' }))
            return
          }
          if (!neshanKey) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'ERROR', message: 'NESHAN_SERVICE_API_KEY not configured in back/.env.local' }))
            return
          }

          try {
            const url = `https://api.neshan.org/v5/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
            const upstream = await fetch(url, {
              headers: {
                'Api-Key': neshanKey,
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(8000),
            })
            const data: any = await upstream.json().catch(() => ({}))
            if (upstream.ok && (data.status === 'OK' || data.formatted_address)) {
              res.statusCode = 200
              res.setHeader('Content-Type', 'application/json')
              res.end(
                JSON.stringify({
                  status: 'OK',
                  formatted_address: data.formatted_address || '',
                  address: data.formatted_address || '',
                  route_name: data.route_name || '',
                  street: data.route_name || '',
                  neighbourhood: data.neighbourhood || '',
                  neighborhood: data.neighbourhood || '',
                  city: data.city || '',
                  state: data.state || '',
                  province: data.state || '',
                  municipality_zone: data.municipality_zone || '',
                  in_traffic_zone: Boolean(data.in_traffic_zone),
                  in_odd_even_zone: Boolean(data.in_odd_even_zone),
                  county: data.county || '',
                  district: data.district || '',
                }),
              )
            } else {
              res.statusCode = upstream.status || 502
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

        // 2. Neshan Search API (v3)
        if (
          reqUrl.pathname === '/api/neshan/geocode/search' ||
          reqUrl.pathname === '/api/neshan/geocode/forward' ||
          reqUrl.pathname === '/api/parsimap/geocode/forward'
        ) {
          const term = reqUrl.searchParams.get('term') || reqUrl.searchParams.get('q') || ''
          const lat = parseFloat(reqUrl.searchParams.get('lat') || '35.6892')
          const lng = parseFloat(reqUrl.searchParams.get('lng') || '51.389')

          if (!term.trim()) {
            res.statusCode = 200
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'OK', items: [] }))
            return
          }
          if (!neshanKey) {
            res.statusCode = 500
            res.setHeader('Content-Type', 'application/json')
            res.end(JSON.stringify({ status: 'ERROR', message: 'NESHAN_SERVICE_API_KEY not configured in back/.env.local' }))
            return
          }

          try {
            const queryObj = {
              term: term.trim(),
              center: {
                latitude: lat,
                longitude: lng,
              },
            }
            const encodedQuery = encodeURIComponent(JSON.stringify(queryObj))
            const url = `https://api.neshan.org/v3/search?q=${encodedQuery}`
            const upstream = await fetch(url, {
              headers: {
                'Api-Key': neshanKey,
                Accept: 'application/json',
              },
              signal: AbortSignal.timeout(8000),
            })
            const data: any = await upstream.json().catch(() => ({}))
            if (upstream.ok && Array.isArray(data?.items)) {
              res.statusCode = 200
              res.setHeader('Content-Type', 'application/json')
              res.end(
                JSON.stringify({
                  status: 'OK',
                  count: data.count || data.items.length,
                  items: data.items,
                }),
              )
            } else {
              res.statusCode = upstream.status || 502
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
  plugins: [react(), neshanDevProxyPlugin()],
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
})

