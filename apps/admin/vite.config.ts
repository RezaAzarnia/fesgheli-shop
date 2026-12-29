import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** The API answers under the address of the panel, as it will on the server: no other origin, no CORS. */
const proxy = { '/api/v1': { target: process.env.API_URL ?? 'http://127.0.0.1:3100' } }

/** What a browser must refuse here even if a mistake lets foreign text into a page. The server that gives out the built files has to send the same. */
const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"

export default defineConfig(({ command, isPreview }) => ({
  plugins: [react()],
  ...(process.env.VITE_CACHE_DIR ? { cacheDir: process.env.VITE_CACHE_DIR } : {}),
  server: { host: '127.0.0.1', port: 3101, strictPort: true, proxy },
  preview: { host: '127.0.0.1', port: 3101, strictPort: true, proxy, headers: { 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' } },
  build: { sourcemap: command === 'build' && !isPreview ? false : undefined, assetsInlineLimit: 0 },
}))
