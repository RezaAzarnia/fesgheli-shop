// Opens every page of design B at 1440, 820 and 390 px, then runs the main interactions. One browser, one page at a time.
// Usage: node prototypes/admin-v2/b-glass/check.cjs [route ...]   (with routes: only those pages are opened)
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url')
const { chromium } = require(path.join(__dirname, '../../../front/node_modules/playwright-core'))
const OUT = path.join(__dirname, '../../screenshots/admin-v2/b'); fs.mkdirSync(OUT, { recursive: true })
const U = process.env.DESIGN_URL || pathToFileURL(path.join(__dirname, 'index.html')).href, only = process.argv.slice(2)
const ALL = ['dashboard', 'products', 'products/new', 'products/edit/113', 'products/categories', 'products/collections', 'products/colors', 'products/sizes', 'products/guide', 'products/brands', 'products/attributes', 'products/images', 'products/excel', 'stock', 'stock/moves', 'stock/count', 'purchases', 'suppliers', 'orders', 'orders/10905', 'shipping', 'returns', 'customers', 'discounts', 'finance', 'reports', 'expenses', 'settings', 'staff', 'login']
const R = only.length ? only : ALL
let bad = 0, n = 0
const ok = (t, c, x = '') => { n++; if (!c) { bad++; console.log('FAIL', t, x) } }
const inspect = () => {
  const seen = (e) => e.getClientRects().length > 0
  const name = (e) => e.textContent.trim() || e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.closest('label')?.innerText.trim() || e.labels?.length || e.title
  return { over: document.documentElement.scrollWidth - innerWidth, h1: [...document.querySelectorAll('h1')].filter(seen).length, title: document.querySelector('#view h1')?.textContent ?? '', len: document.querySelector('#view').innerText.trim().length, junk: (document.body.innerText.match(/undefined|NaN|\[object|null/) || [''])[0], noname: [...document.querySelectorAll('button,a,input,select,textarea')].filter((e) => seen(e) && !name(e)).map((e) => e.outerHTML.slice(0, 100)), broken: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.src) }
}
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
  const page = async (w, h) => { const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 })).newPage(); p.setDefaultTimeout(4000); p.errs = []; p.on('pageerror', (e) => p.errs.push(String(e))); p.on('console', (m) => m.type() === 'error' && p.errs.push(m.text())); p.on('requestfailed', (r) => p.errs.push('missing ' + r.url())); await p.goto(U); return p }
  const go = async (p, r) => { await p.evaluate((x) => { location.hash = x }, r); await p.waitForTimeout(260) }
  const sweep = async (w, h) => {
    const p = await page(w, h), titles = new Set()
    for (const r of R) {
      p.errs.length = 0; await go(p, r); await p.evaluate(async () => { document.querySelectorAll('img').forEach((i) => { i.loading = 'eager' }); await Promise.race([Promise.all([...document.images].map((i) => i.decode().catch(() => 0))), new Promise((f) => setTimeout(f, 2500))]) })
      const x = await p.evaluate(inspect); titles.add(x.title)
      ok(`${r} ${w}: no error`, !p.errs.length, p.errs.join(' | ')); ok(`${r} ${w}: fits`, x.over <= 0, x.over); ok(`${r} ${w}: one h1`, x.h1 === 1, x.h1); ok(`${r} ${w}: content`, x.len > 40 && !x.junk, `${x.len} ${x.junk}`); ok(`${r} ${w}: controls named`, !x.noname.length, x.noname.slice(0, 2).join(' ')); ok(`${r} ${w}: photos load`, !x.broken.length, x.broken[0])
      await p.waitForTimeout(r === 'dashboard' || r === 'reports' ? 700 : 60)
      await p.screenshot({ path: path.join(OUT, `${r.replaceAll('/', '-')}-${w}.jpg`), type: 'jpeg', quality: 62, fullPage: true })
    }
    // An unknown route falls back to the dashboard; equal titles would hide a missing page
    ok(`${w}: every route has its own page`, titles.size === R.length, `${titles.size}/${R.length}`)
    await p.context().close()
  }
  const act = async () => {
    const p = await page(1440, 900), vis = (s) => p.isVisible(s), txt = (s) => p.locator(s).first().innerText(), cnt = (s) => p.locator(s).count()
    const shot = async (f, full = false) => { await p.waitForTimeout(260); await p.screenshot({ path: path.join(OUT, f + '.jpg'), type: 'jpeg', quality: 66, fullPage: full }) }
    // Navigation and search
    await p.click('.nav [data-do="mega:products"]'); ok('mega popover opens', await vis('.mega')); await shot('x-mega'); await p.keyboard.press('Escape'); ok('Escape closes the popover', !(await vis('.mega'))); ok('focus returns to its button', await p.evaluate(() => document.activeElement.dataset.do === 'mega:products'))
    await p.keyboard.press('Control+k'); ok('Ctrl K opens search', await vis('.cmd')); await p.fill('.cmd input', 'رامپر'); ok('search finds products', (await txt('#res')).includes('رامپر')); await shot('x-search'); await p.fill('.cmd input', '10905'); ok('search finds an order', (await txt('#res')).includes('۱۰۹۰۵')); await p.keyboard.press('Escape'); ok('Escape closes search', !(await vis('.cmd')))
    await p.keyboard.press('Control+k'); await p.fill('.cmd input', 'گردش'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); ok('search opens a page', p.url().endsWith('#stock/moves'))
    // Dashboard chart
    await go(p, 'dashboard'); await p.locator('#trend').scrollIntoViewIfNeeded(); const box = await p.locator('#trend svg').boundingBox(); await p.mouse.move(box.x + box.width * .4, box.y + 120); ok('chart hover shows the day', (await txt('.tip')).includes('سفارش')); await shot('x-chart'); await p.click('[data-do="span:7"]'); ok('chart range changes', (await txt('#tl')).includes('۷'))
    const wait = await txt('.stage.new .top b'); await p.click('.stage.new .btn'); ok('an order moves on from the dashboard', (await txt('.stage.new .top b')) !== wait)
    // Products
    await go(p, 'products'); const all = await cnt('.plist tbody tr'); await p.click('[data-do=filters]'); await p.click('[data-do="fpick:cat:ست لباس"]'); await shot('x-filter'); await p.keyboard.press('Escape'); const some = await cnt('.plist tbody tr'); ok('filter narrows', some > 0 && some < all, `${some}/${all}`); ok('filter chip', (await cnt('.chip.rm')) === 1); await p.click('.chip.rm'); ok('chip removes the filter', (await cnt('.plist tbody tr')) === all)
    await p.fill('[data-in=pq]', 'پاپوش'); ok('quick search', (await p.locator('.plist .pr b').allInnerTexts()).every((t) => t.includes('پاپوش'))); await p.fill('[data-in=pq]', '')
    await p.click('[data-do="view:draft"]'); ok('saved view', (await p.locator('.plist .st').allInnerTexts()).every((t) => t.includes('پیش‌نویس'))); await p.click('[data-do="view:all"]')
    await p.click('.plist tbody .ck >> nth=0'); await p.click('.plist tbody .ck >> nth=1'); ok('bulk bar counts', (await txt('#bulk b')).includes('۲')); await shot('x-bulk'); await p.click('[data-do="bulk:archived"]'); await p.click('[data-do=yes]'); ok('bulk archive', (await cnt('.plist tbody tr')) === all - 2 && !(await cnt('#bulk .glass')))
    await p.click('.plist tbody tr >> nth=0', { button: 'right' }); ok('context menu', await vis('[role=menu]')); await p.keyboard.press('Escape'); ok('Escape closes the menu', !(await vis('[role=menu]')))
    await p.click('.plist .pr >> nth=0'); ok('drawer opens', await vis('.drawer')); await shot('x-quick'); await p.fill('#qp', '۵۰۰۰۰۰'); await p.fill('#qc', ''); await p.click('.drawer footer .btn.p'); ok('quick edit saves', (await txt('.plist .pc .mo')).includes('۵۰۰٬۰۰۰')); await p.click('.plist .pr >> nth=0'); await p.keyboard.press('Escape'); ok('Escape closes the drawer', !(await vis('.drawer'))); ok('focus returns to the row', await p.evaluate(() => document.activeElement.matches('.pr')))
    // Product form
    await go(p, 'products/new'); await p.click('[data-do=fpub]'); ok('incomplete product is not published', (await txt('.modal')).includes('قیمت فروش')); await p.keyboard.press('Escape')
    await p.fill('[data-k=name]', 'رامپر آزمایشی'); await p.selectOption('[data-k=category]', 'سرهمی و رامپر'); await p.click('[data-do=phadd]'); await p.click('.lib button >> nth=2')
    for (const x of ['fcolor:تراکوتا', 'fcolor:زیتونی', 'fsize:۰ تا ۳ ماه', 'fsize:۳ تا ۶ ماه', 'fsize:۶ تا ۹ ماه']) await p.click(`[data-do="${x}"]`)
    ok('variants build themselves', (await txt('#vcount')).includes('۶')); ok('SKU made by itself', (await txt('.vb td small')).includes('TER-1')); await p.fill('[data-k=price]', '450000'); await p.fill('[data-k=cost]', '240000')
    await p.click('.vb td button >> nth=1'); await p.fill('#vp', '480000'); await p.click('[data-do^=vsave]'); ok('price exception', (await cnt('.vb .own')) === 1); await p.click('.vb td button >> nth=5'); await p.click('#vo'); await p.click('[data-do^=vsave]'); ok('a combination can be left out', (await txt('#vcount')).includes('۵')); await p.evaluate(() => scrollTo(0, 0)); await shot('x-form', true)
    await p.click('[data-do=fpub]'); await p.waitForTimeout(250); ok('product published', p.url().endsWith('#products') && (await txt('.plist')).includes('رامپر آزمایشی'))
    // Stock
    await go(p, 'stock'); await p.click('.mx button >> nth=0'); await p.click('[data-do=asave]'); ok('correction needs a reason', (await txt('#aerr')).includes('دلیل')); await p.click('[data-do="adir:in"]'); await p.click('[data-do="awhy:رسیدن کالا"]'); await shot('x-adjust'); await p.click('[data-do=asave]'); ok('correction applied', !(await vis('.drawer'))); await go(p, 'stock/moves'); ok('correction is in the ledger', (await txt('.mv tbody tr')).includes('رسیدن کالا')); ok('a movement has no delete', (await cnt('.mv [data-do*=del]')) === 0)
    await go(p, 'products/excel'); const price = () => p.evaluate(() => B.D.products.map((x) => x.price).join()); await p.click('[data-do=xread]'); const before = await price(); ok('Excel preview shows three errors', (await cnt('.rowbad')) === 3); await shot('x-excel'); await p.click('[data-do=xapply]'); ok('Excel asks and has changed nothing', (await vis('.modal')) && (await price()) === before); await p.click('[data-do=yes]'); ok('Excel applied after yes', (await price()) !== before)
    await go(p, 'stock/count'); await p.click('.scopes button >> nth=0'); await p.fill('.cl input >> nth=0', '99'); await shot('x-count'); await p.click('[data-do=cdiff]'); ok('count shows differences first', (await txt('#view')).includes('هنوز عوض نشده')); await shot('x-diff'); await p.click('[data-do=capply]'); await p.click('[data-do=yes]'); await p.waitForTimeout(250); ok('count goes to the ledger', (await txt('.mv')).includes('انبارگردانی'))
    // Collections, categories, new order, sign-in
    await go(p, 'products/collections'); await p.click('.ccard >> nth=0'); const c1 = await txt('#ccount'); await p.click('[data-do="rval:0:پسرانه"]'); ok('collection preview is live', (await txt('#ccount')) !== c1); await shot('x-collection'); await p.keyboard.press('Escape')
    await go(p, 'products/categories'); const c0 = await txt('.tree li >> nth=0 >> .nm b'); await p.click('[data-do="catmove:0:1"]'); ok('category moves', (await txt('.tree li >> nth=1 >> .nm b')) === c0)
    await p.click('[data-do=quickmenu] >> nth=0'); await p.click('[data-do="menu:neworder"]'); await p.fill('#nc', 'سارا صادقی'); await p.click('#nres button >> nth=0'); if (await vis('[role=menu]')) await p.click('[role=menu] .mi >> nth=0'); await shot('x-order'); await p.click('[data-do=nosave]'); await go(p, 'orders'); ok('new order made', (await txt('#olist')).includes('۱۰۹۰۶'))
    await go(p, 'login'); await p.fill('#l1', '۰۹۱۲۰۰۰۰۰۰۰'); await p.fill('#l2', 'x'); await p.click('#lf .p'); await p.fill('.otp input >> nth=0', '12'); await p.click('#lf .p'); ok('short code refused', (await txt('#lerr')).includes('شش')); await p.fill('.otp input >> nth=0', '123456'); await shot('x-login2'); await p.click('#lf .p'); await p.waitForTimeout(250); ok('sign-in ends at the dashboard', p.url().endsWith('#dashboard')); ok('interactions: no error', !p.errs.length, p.errs.join(' | ')); await p.context().close()
    // Phone
    const m = await page(390, 844), ms = (f) => m.screenshot({ path: path.join(OUT, f + '.jpg'), type: 'jpeg', quality: 66 }); await m.waitForTimeout(500); await ms('x-phone-dash'); await m.tap('#dock [data-do=more]'); await m.waitForTimeout(260); ok('phone: all sections open', await m.isVisible('.drawer .more')); await ms('x-phone-more'); await m.keyboard.press('Escape'); await go(m, 'products'); await m.tap('.plist .pr >> nth=0'); await m.waitForTimeout(260); await ms('x-phone-quick'); ok('phone: quick edit fits', await m.evaluate(() => document.querySelector('.drawer .body').scrollWidth <= document.querySelector('.drawer .body').clientWidth)); await m.keyboard.press('Escape'); await go(m, 'stock'); await m.tap('.mx button >> nth=0'); await m.waitForTimeout(260); await ms('x-phone-adjust'); const s = await m.locator('[data-do=asave]').boundingBox(); ok('phone: save in reach', s.y + s.height < 844, s.y); ok('phone: no error', !m.errs.length, m.errs.join(' | ')); await m.context().close()
    // Fallback without transparency
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }), t = await c.newPage(); await (await c.newCDPSession(t)).send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] }); await t.goto(U); ok('reduced transparency: solid bar', await t.evaluate(() => { const s = getComputedStyle(document.querySelector('.bar')); return s.backgroundColor === 'rgb(255, 255, 255)' && s.backdropFilter === 'none' })); await c.close()
  }
  try { for (const [w, h] of [[1440, 900], [820, 1100], [390, 844]]) await sweep(w, h); if (!only.length) await act() } catch (e) { bad++; console.log('FAIL script', String(e.message).split('\n').slice(0, 4).join(' | '), (e.stack.match(/check\.cjs:\d+:\d+/g) || []).join(' ')) }
  await b.close(); console.log(`${R.length} pages x 3 widths; ${n - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0)
})()
