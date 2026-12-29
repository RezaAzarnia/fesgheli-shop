// Shows the three designs of the panel in the browser, on this computer only: node prototypes/admin-v2/serve.mjs   Port: DESIGN_PORT, 3120 when not set.
import { createReadStream, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..'), PORT = Number(process.env.DESIGN_PORT ?? 3120)
/** Nothing else of the project is given out. */
const OPEN = ['prototypes', 'front/public'].map((d) => join(ROOT, d) + sep)
const DESIGNS = { a: ['a-minimal', 'طرح A: مینیمال'], b: ['b-glass', 'طرح B: شیشه‌ای'], c: ['c-boutique', 'طرح C: بوتیک'] }
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2' }
const START = `<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>سه طرح پنل فسقلی</title><link rel="icon" href="data:,">
<style>body{font:16px/2 Tahoma,sans-serif;max-width:32rem;margin:12vh auto;padding:0 1rem}a{display:block}</style><h1 style="font-size:1.25rem">سه طرح پنل فسقلی</h1><p>داده‌های هر سه طرح نمایشی است.</p>${Object.entries(DESIGNS).map(([k, [, name]]) => `<a href="/${k}">${name}</a>`).join('')}</html>`

createServer((req, res) => {
  const end = (status, headers, body = '') => res.writeHead(status, { 'cache-control': 'no-store', ...headers }).end(body)
  let path
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { return end(400, {}) }
  if (path.includes('\0')) return end(400, {})
  if (path === '/favicon.ico') return end(204, {})
  if (path === '/') return end(200, { 'content-type': TYPES['.html'] }, START)
  const design = DESIGNS[path.replace(/^\/|\/$/g, '')]
  if (design) return end(302, { location: `/prototypes/admin-v2/${design[0]}/index.html` })
  const file = resolve(join(ROOT, path)), type = TYPES[extname(file).toLowerCase()]
  if (!OPEN.some((d) => file.startsWith(d)) || !type || !statSync(file, { throwIfNoEntry: false })?.isFile()) return end(404, {})
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' })
  createReadStream(file).on('error', () => res.destroy()).pipe(res)
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. The designs may already be open: http://127.0.0.1:${PORT}/` : e); process.exit(1) })
  .listen(PORT, '127.0.0.1', () => { console.log(`Start page: http://127.0.0.1:${PORT}/`); for (const k in DESIGNS) console.log(`Design ${k.toUpperCase()}:   http://127.0.0.1:${PORT}/${k}`); console.log('Stop: Ctrl+C') })
