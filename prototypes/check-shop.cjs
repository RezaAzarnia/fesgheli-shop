// Shopping-path prototype: every page at 1440 and 390 px plus the full path. Usage: node prototypes/check-shop.cjs
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url')
const { chromium } = require(path.join(__dirname, '../front/node_modules/playwright-core'))
const OUT = path.join(__dirname, 'screenshots/shop'); fs.mkdirSync(OUT, { recursive: true })
const U = pathToFileURL(path.join(__dirname, 'storefront-shop/index.html')).href
let bad = 0, n = 0; const ok = (t, c, x = '') => { n++; if (!c) { bad++; console.log('FAIL', t, x) } }
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
  const run = async (w, h, theme) => {
    const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage(); p.setDefaultTimeout(4000); const errs = []; p.on('pageerror', (e) => errs.push(String(e))); p.on('requestfailed', (r) => errs.push('missing ' + r.url())); await p.goto(U)
    const go = async (r) => { await p.evaluate((x) => { location.hash = x }, r); await p.waitForTimeout(150) }
    if (theme) await p.evaluate((t) => window.eval(`theme('${t}')`), theme)
    const snap = async (name) => { const x = await p.evaluate(() => { document.querySelectorAll('img').forEach((i) => (i.loading = 'eager')); return { over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('main h1').length, junk: /undefined|NaN/.test(document.querySelector('main').innerText) } }); ok(`${name} ${w}`, x.over <= 0 && x.h1 === 1 && !x.junk, JSON.stringify(x)); await p.waitForTimeout(200); await p.screenshot({ path: path.join(OUT, `${name}-${theme ? theme + '-' : ''}${w}.jpg`), type: 'jpeg', quality: 68, fullPage: true }) }
    await snap('shop'); await go('product/mellow-bear-romper'); await snap('product'); await go('cart'); await snap('cart'); await go('checkout'); await snap('checkout'); await go('account'); await snap('account')
    if (!theme) {
      await go('shop'); const all = await p.locator('.pc').count()
      if (w < 1000) { await p.click('#fo'); await p.click('#sheet [data-f="age:0-3"]'); await p.screenshot({ path: path.join(OUT, 'filters-390.jpg'), type: 'jpeg', quality: 68 }); await p.click('#sheet footer [data-x]') } else await p.click('.flt [data-f="age:0-3"]')
      ok('age filter narrows ' + w, (await p.locator('.pc').count()) < all); await p.click('#cl'); ok('clear restores', (await p.locator('.pc').count()) === all)
      await p.fill('.search input', 'بادی'); await p.press('.search input', 'Enter'); ok('search', (await p.locator('.pc').count()) === 1); await p.fill('.search input', 'کفش'); await p.press('.search input', 'Enter'); ok('empty state', await p.isVisible('.none'))
      await go('product/mellow-bear-romper'); const vis = '[data-add]:visible >> nth=-1'; await p.click(vis); ok('size required', (await p.textContent('#szo .err')).includes('سایز')); await p.click('.sz button:not([disabled]) >> nth=0'); await p.click(vis); ok('added to cart', (await p.textContent('#cc')) === '۴', await p.textContent('#cc'))
      await p.click('#sg'); ok('size guide opens', await p.isVisible('#sheet table')); await p.keyboard.press('Escape'); ok('Escape closes', !(await p.isVisible('#sheet')))
      await go('cart'); const before = await p.textContent('.sm dd.t'); await p.click('summary'); await p.fill('#cp input', 'BAD'); await p.click('#cp button'); ok('bad coupon', (await p.textContent('.panel .err')).includes('معتبر نیست')); await p.fill('#cp input', 'welcome10'); await p.click('#cp button'); ok('coupon lowers total', (await p.textContent('.sm dd.t')) !== before)
      await go('checkout'); ok('pay locked first', await p.isDisabled('[data-pay]')); await p.fill('[name=m]', '123'); await p.click('#f1 .b1'); ok('bad phone refused', (await p.textContent('#f1 .er')).length > 5); await p.fill('[name=m]', '۰۹۱۲۰۰۰۰۰۰۰'); await p.click('#f1 .b1'); await p.fill('[name=c]', '۱۲۳۴۵۶'); await p.click('#f1 .b1'); await p.click('#f2 .b1'); ok('pay unlocked', !(await p.isDisabled('[data-pay]'))); await p.click('[name=sh][value=courier]'); await p.screenshot({ path: path.join(OUT, `checkout-ready-${w}.jpg`), type: 'jpeg', quality: 68, fullPage: true })
    }
    ok(`no errors ${w}`, !errs.length, errs.join())
  }
  try { await Promise.all([run(1440, 900), run(390, 844), run(1440, 900, 'cream'), run(390, 844, 'dark')]) } catch (e) { bad++; console.log('FAIL script', String(e.message).split('\n').slice(0, 3).join(' | ')) }
  await b.close(); console.log(`${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
})()
