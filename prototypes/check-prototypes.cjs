// Opens both prototypes from disk, exercises the main interactions and writes screenshots to prototypes/screenshots.
// Usage: node prototypes/check-prototypes.cjs
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url')
const { chromium } = require(path.join(__dirname, '../front/node_modules/playwright-core'))
const OUT = path.join(__dirname, 'screenshots'); fs.mkdirSync(OUT, { recursive: true })
const url = (p) => pathToFileURL(path.join(__dirname, p, 'index.html')).href
let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x) }
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
  const open = async (p, w, h, hash = '') => {
    const page = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); page.setDefaultTimeout(5000)
    page.errs = []; page.on('pageerror', (e) => page.errs.push(String(e))); page.on('requestfailed', (r) => page.errs.push('missing ' + r.url()))
    await page.goto(url(p) + hash); await page.evaluate(() => { document.querySelectorAll('img').forEach((i) => (i.loading = 'eager')); return document.fonts.ready }); await page.waitForTimeout(500); return page
  }
  const shot = (p, n, full = true) => p.screenshot({ path: path.join(OUT, n + '.jpg'), type: 'jpeg', quality: 72, fullPage: full })
  const fits = async (p, n) => ok(`${n}: no horizontal overflow`, (await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0)
  const admin = async () => {
    const p = await open('admin-dashboard', 1440, 900); await fits(p, 'admin 1440'); await shot(p, 'admin-dashboard-desktop')
    await p.hover('[data-chart]'); ok('chart tooltip', await p.isVisible('#tip')); await p.click('#tbl'); ok('chart table view', await p.isVisible('.chart table'))
    await p.click('[data-go=paid]'); ok('queue opens filtered orders', (await p.locator('tbody .st').allTextContents()).every((t) => t === 'پرداخت‌شده'))
    await p.click('[data-s=all]'); await shot(p, 'admin-orders-desktop'); await p.fill('#oq', '۱۰۰۲۸۵'); ok('search accepts Persian digits', (await p.locator('tbody tr').count()) === 1)
    await p.click('tbody tr .link'); ok('drawer opens', await p.isVisible('#drawer')); await shot(p, 'admin-order-drawer-desktop', false); await p.click('#adv'); ok('status advances', (await p.locator('#drawer .st').textContent()) === 'بسته‌بندی‌شده')
    await p.keyboard.press('Escape'); ok('Escape closes drawer', !(await p.isVisible('#drawer')))
    await p.keyboard.press('Control+k'); await p.fill('#pq', 'کوپن'); ok('global search finds module', (await p.locator('#pres a[href="#coupons"]').count()) === 1); await p.keyboard.press('Escape')
    await p.goto(url('admin-dashboard') + '#variants'); await p.fill('#s00', '۱۵'); await p.press('#s00', 'Tab'); ok('variant edit shows save bar', await p.isVisible('.savebar')); await shot(p, 'admin-variants-desktop')
    for (const s of ['loading', 'empty', 'error']) { await p.selectOption('#state', s); await p.waitForTimeout(80); await shot(p, 'admin-state-' + s, false) }
    ok('22 modules in navigation', (await p.locator('#side nav a').count()) === 22, await p.locator('#side nav a').count()); ok('admin: no errors', !p.errs.length, p.errs.join())
  }
  const adminM = async () => { const p = await open('admin-dashboard', 390, 844); await fits(p, 'admin 390'); await shot(p, 'admin-dashboard-mobile'); await p.click('#burger'); await p.waitForTimeout(250); ok('mobile menu opens', await p.isVisible('#side nav a')); await shot(p, 'admin-menu-mobile', false); await p.goto(url('admin-dashboard') + '#orders'); await fits(p, 'admin orders 390') }
  const home = async () => {
    const p = await open('storefront-home', 1440, 900); await fits(p, 'home 1440'); await shot(p, 'home-white-desktop')
    await p.click('[data-a="12-18"]'); ok('age tape filters', (await p.textContent('#fitn')).includes('۱۲ تا ۱۸'))
    await p.click('#newg .add'); await p.click('#newg [data-z] >> nth=1'); ok('size choice then cart', (await p.textContent('#cc')) === '۱')
    for (const t of ['cream', 'dark']) { await p.click(`[data-t=${t}]`); await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, 0); document.querySelector('#toast').classList.remove('on') }); await p.waitForTimeout(300); await shot(p, `home-${t}-desktop`) }
    ok('home: no errors', !p.errs.length, p.errs.join())
  }
  const homeM = async () => { const p = await open('storefront-home', 390, 844); await fits(p, 'home 390'); await shot(p, 'home-white-mobile'); console.log('mobile metrics', await p.evaluate(() => ({ pageHeight: document.documentElement.scrollHeight, firstProductTop: Math.round(document.querySelector('.pc').getBoundingClientRect().top) }))) }
  try { await Promise.all([admin(), adminM(), home(), homeM()]) } catch (e) { bad++; console.log('FAIL script', String(e.message).split('\n').slice(0, 3).join(' | ')) }
  await b.close(); console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0)
})()
