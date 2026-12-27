// Opens every admin screen at 1440 and 390 px: no errors, no overflow, no nameless controls. Then runs key interactions.
// Usage: node prototypes/check-admin.cjs   (screenshots go to prototypes/screenshots/admin)
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url')
const { chromium } = require(path.join(__dirname, '../front/node_modules/playwright-core'))
const OUT = path.join(__dirname, 'screenshots/admin'); fs.mkdirSync(OUT, { recursive: true })
const U = pathToFileURL(path.join(__dirname, 'admin-dashboard/index.html')).href
const R = ['dashboard', 'orders', 'shipping', 'shipping/methods', 'returns', 'customers', 'pos', 'products', 'products/edit', 'products/new', 'products/import', 'variants', 'categories', 'categories/collections', 'inventory', 'inventory/log', 'stocktake', 'basics', 'basics/colors', 'basics/sizes', 'basics/attrs', 'sizes', 'purchases', 'purchases/suppliers', 'payments', 'payments/refunds', 'payments/match', 'finance', 'finance/expenses', 'finance/prices', 'reports', 'reports/products', 'reports/stock', 'reports/customers', 'content', 'content/pages', 'content/page-terms', 'content/menus', 'content/identity', 'content/seo', 'content/media', 'coupons', 'coupons/festivals', 'reviews', 'marketing', 'marketing/log', 'marketing/campaigns', 'staff', 'staff/roles', 'security', 'security/events', 'settings', 'settings/order', 'settings/returns', 'settings/pay', 'settings/holiday', 'account', 'login']
let bad = 0, n = 0
const ok = (t, c, x = '') => { n++; if (!c) { bad++; console.log('FAIL', t, x) } }
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
  const page = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); p.setDefaultTimeout(4000); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e))); p.on('requestfailed', (r) => p.errs.push('missing ' + r.url())); await p.goto(U); return p }
  const sweep = async (w, h, list) => {
    const p = await page(w, h)
    for (const r of list) {
      p.errs.length = 0; await p.evaluate((x) => { location.hash = x }, r); await p.waitForTimeout(170)
      const x = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, len: document.querySelector('#view').innerText.trim().length, h1: document.querySelectorAll('#view h1').length, junk: /undefined|NaN|\[object/.test(document.querySelector('#view').innerText), noname: [...document.querySelectorAll('#view button,#view a,#view input,#view select,#view textarea')].filter((e) => !(e.innerText?.trim() || e.getAttribute('aria-label') || e.closest('label')?.innerText.trim() || e.labels?.length || e.title)).map((e) => e.outerHTML.slice(0, 90)) }))
      ok(`${r} ${w}: no error`, !p.errs.length, p.errs.join()); ok(`${r} ${w}: fits`, x.over <= 0, x.over); ok(`${r} ${w}: has content`, x.len > 40 && x.h1 === 1 && !x.junk, JSON.stringify(x)); ok(`${r} ${w}: controls named`, !x.noname.length, x.noname.slice(0, 2).join(' '))
      await p.screenshot({ path: path.join(OUT, `${r.replace('/', '-')}-${w}.jpg`), type: 'jpeg', quality: 60, fullPage: true })
    }
    await p.close()
  }
  const act = async () => {
    const p = await page(1440, 900), go = async (r) => { await p.evaluate((x) => { location.hash = x }, r); await p.waitForTimeout(120) }, vis = (s) => p.isVisible(s)
    await go('products'); await p.fill('[data-tq=prod]', 'رامپر'); ok('product search', (await p.locator('tbody tr').allInnerTexts()).every((t) => t.includes('رامپر'))); await p.click('tbody .link >> nth=0'); await p.waitForTimeout(150); ok('row opens editor', await vis('[data-form]')); await p.fill('[name=n]', 'x'); ok('unsaved bar', await vis('.savebar'))
    await go('products/new'); await p.click('#pub'); ok('publish blocked when incomplete', await vis('.modal .dots')); await p.keyboard.press('Escape'); ok('Escape closes dialog', !(await vis('.modal')))
    await go('products/import'); await p.click('[data-n]'); ok('import shows row errors', (await p.locator('tbody tr').count()) === 3)
    await go('inventory'); await p.click('[data-act] >> nth=0'); await p.fill('.modal [name=n]', '۲۵'); await p.click('.modal .primary'); ok('adjustment needs a note', (await p.textContent('.modal .err')).includes('توضیح')); await p.fill('.modal [name=w]', 'شمارش'); await p.click('.modal .primary'); ok('adjustment applied', (await p.locator('tbody tr >> nth=0').innerText()).includes('۲۵'))
    await go('stocktake'); await p.click('#end'); await p.click('.modal .primary'); ok('a line that moved blocks the end of the count', (await p.textContent('.modal .err')).includes('شمارش دوباره')); await p.keyboard.press('Escape')
    await go('payments/refunds'); await p.click('[data-act] >> nth=0'); await p.fill('.modal [name=c]', '12'); await p.click('.modal .primary'); ok('refund needs full code', await vis('.modal .err')); await p.keyboard.press('Escape')
    await go('content'); const first = await p.locator('.secs .link >> nth=0').innerText(); ok('publish disabled without change', await p.isDisabled('#hp')); await p.click('[data-d="0"]'); ok('section moves', (await p.locator('.secs .link >> nth=1').innerText()) === first); ok('publish enabled', !(await p.isDisabled('#hp'))); const k = await p.locator('.ps').count(); await p.locator('.secs .tg').nth(3).click(); ok('toggle hides in preview', (await p.locator('.ps').count()) === k - 1); await p.click('#ha'); await p.click('.modal .primary'); ok('new section needs a title', await vis('.modal .err')); await p.fill('.modal [name=t]', 'تست'); await p.click('.modal .primary'); ok('section added', (await p.locator('.secs li').count()) === 10)
    await go('coupons'); await p.click('tbody .link >> nth=0'); await p.fill('#cf [name=v]', '۲۰'); ok('coupon example updates', (await p.textContent('#cs')).includes('۵۰٬۰۰۰')); await p.keyboard.press('Escape')
    await go('returns'); await p.click('tbody .link >> nth=0'); await p.click('#ro'); ok('return advances', (await p.textContent('#drawer .st')).includes('در راه برگشت')); await p.keyboard.press('Escape')
    await go('pos'); await p.click('.tiles button >> nth=0'); await p.click('.modal .primary'); ok('till adds item', (await p.locator('.bill .line').count()) === 1)
    await go('login'); await p.click('.login .primary'); await p.fill('.code', '123'); await p.click('.login .primary'); ok('short MFA code refused', await vis('.login .err')); await p.fill('.code', '۱۲۳۴۵۶'); await p.click('.login .primary'); await p.waitForTimeout(150); ok('login ends on dashboard', p.url().endsWith('#dashboard')); ok('interactions: no error', !p.errs.length, p.errs.join())
  }
  const h = Math.ceil(R.length / 2)
  try { await Promise.all([sweep(1440, 900, R.slice(0, h)), sweep(1440, 900, R.slice(h)), sweep(390, 844, R.slice(0, h)), sweep(390, 844, R.slice(h)), act()]) } catch (e) { bad++; console.log('FAIL script', String(e.message).split('\n').slice(0, 4).join(' | ')) }
  await b.close(); console.log(`${R.length} screens x 2 widths; ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
})()
