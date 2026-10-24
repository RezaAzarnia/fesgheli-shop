import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // One fixed address: on Node 17+ Vite's default "localhost" can bind IPv6 (::1) only,
  // and a second `npm run dev` would silently pick another port. Pinning the host and
  // using strictPort makes the dev URL always http://127.0.0.1:5173 and makes a duplicate
  // server fail loudly instead of sharing the dependency cache.
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
})
