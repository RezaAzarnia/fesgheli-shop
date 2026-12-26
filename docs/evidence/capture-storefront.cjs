// Captures every storefront route (full page, white theme) at 1440 px and 390 px.
// Usage: node docs/evidence/capture-storefront.cjs <output-dir>      (BASE / CHROME_PATH as in front/e2e)
// Used for the "before" set in Phase 0; re-run with another output directory for "after".
const path = require('path')
const fs = require('fs')
const { chromium } = require(path.join(__dirname, '../../front/node_modules/playwright-core'))

const BASE = process.env.BASE || 'http://127.0.0.1:5173'
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const OUT = path.resolve(process.argv[2] || path.join(__dirname, 'storefront-before'))
fs.mkdirSync(OUT, { recursive: true })

const PAGES = [
  ['01-home', '/'], ['02-shop', '/shop'], ['03-categories', '/categories'], ['04-category', '/category/girls'],
  ['05-product', '/product/mellow-bear-romper'], ['06-product-basic', '/product/sand-waffle-blanket'],
  ['07-search', '/search?q=%D8%B3%D8%B1%D9%87%D9%85%DB%8C'], ['08-search-empty', '/search?q=zzzz'],
  ['09-wishlist', '/wishlist'], ['10-about', '/about'], ['11-contact', '/contact'], ['12-cart', '/cart'],
  ['13-shipping', '/checkout/shipping'], ['14-payment', '/checkout/payment'], ['15-payment-success', '/payment/success'],
  ['16-payment-failed', '/payment/failed'], ['17-account', '/account'], ['18-orders', '/account/orders'],
  ['19-order-details', '/account/orders/FES-14039824'], ['20-addresses', '/account/addresses'],
  ['21-personal-info', '/account/personal-info'], ['22-invoice', '/invoice/FES-14039824'],
  ['23-login', '/auth/login'], ['24-otp', '/auth/otp'], ['25-not-found', '/404'],
]
const SIZES = [['desktop', 1440, 900], ['mobile', 390, 844]]

;(async () => {
  const browser = await chromium.launch({ executablePath: CHROME })
  let failed = 0
  try {
    await Promise.all(SIZES.map(async ([label, width, height]) => {
      const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' })
      await ctx.addInitScript(() => localStorage.setItem('fesgholi:pending-phone', '"09123456789"'))
      const page = await ctx.newPage()
      for (const [name, url] of PAGES) {
        try {
          await page.goto(BASE + url, { waitUntil: 'load', timeout: 15000 })
          // Lazy routes render an aria-busy fallback first: wait for real page content.
          await page.waitForFunction(() => !document.querySelector('[aria-busy=true]') && (document.querySelector('main')?.innerText.trim().length ?? 0) > 80, null, { timeout: 10000 })
          await page.evaluate(async () => {
            document.querySelectorAll('img[loading=lazy]').forEach((i) => (i.loading = 'eager'))
            await document.fonts.ready
            await Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 3000))])
          })
          await page.screenshot({ path: path.join(OUT, `${name}-${label}.jpg`), fullPage: true, type: 'jpeg', quality: 60 })
        } catch (e) {
          failed++
          console.error(`FAILED ${name}-${label}: ${String(e.message).split('\n')[0]}`)
        }
      }
    }))
  } finally {
    await browser.close()
  }
  console.log(`${PAGES.length * SIZES.length - failed} captured, ${failed} failed -> ${OUT}`)
  process.exit(failed ? 1 : 0)
})()
