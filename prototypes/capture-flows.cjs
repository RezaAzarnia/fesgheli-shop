// Walks through the three flows of Phase 3 in the admin prototype by real clicks, and keeps one picture per step.
// Usage: node prototypes/capture-flows.cjs   (pictures go to prototypes/screenshots/flows; a step that does not work fails)
const path = require('path'), fs = require('fs'), { pathToFileURL } = require('url')
const { chromium } = require(path.join(__dirname, '../front/node_modules/playwright-core'))
const OUT = path.join(__dirname, 'screenshots/flows'); fs.mkdirSync(OUT, { recursive: true })
const U = pathToFileURL(path.join(__dirname, 'admin-dashboard/index.html')).href
const must = (c, t) => { if (!c) throw new Error('the flow is broken: ' + t) }
;(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
  try {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 860 } })).newPage(); p.setDefaultTimeout(5000)
    const errs = []; p.on('pageerror', (e) => errs.push(String(e)))
    await p.goto(U)
    const go = async (r) => { await p.evaluate((x) => { location.hash = x }, r); await p.waitForTimeout(200) }
    const shot = async (n, full) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, n + '.jpg'), type: 'jpeg', quality: 70, fullPage: !!full }) }
    const quiet = () => p.evaluate(() => document.querySelector('#toast').classList.remove('on'))

    // 1. a product, from an empty form to publishing
    await go('products'); await shot('product-1-list')
    await p.click('#view a[href="#products/new"]'); await p.waitForTimeout(200); await p.click('#pub')
    must((await p.locator('.modal .dots li').count()) === 3, 'an empty product must not be published'); await shot('product-2-not-ready'); await p.keyboard.press('Escape')
    await p.fill('[name=n]', 'سرهمی نخی طرح ابر'); await p.click('#addimg'); await p.click('#addimg'); await quiet(); await shot('product-3-name-and-photos')

    // 2. colours, sizes and variants, in the same product
    await p.click('#build [data-c] >> nth=0'); await p.click('#build [data-c] >> nth=2'); await p.locator('#build').scrollIntoViewIfNeeded(); await shot('variant-1-colours')
    await p.click('#build [data-s] >> nth=0'); await p.click('#build [data-s] >> nth=1'); await p.click('#build [data-s] >> nth=2')
    must((await p.locator('#build tbody tr').count()) === 6, 'two colours and three sizes make six variants')
    await p.fill('#allp', '398000'); await p.press('#allp', 'Tab'); await p.fill('#build [data-st] >> nth=0', '12'); await p.press('#build [data-st] >> nth=0', 'Tab')
    await p.locator('#build').evaluate((e) => e.scrollIntoView()); await p.evaluate(() => { document.activeElement.blur(); scrollTo(0, 0) }); await shot('variant-2-table', true)
    await p.selectOption('#sys', 'عددی'); must((await p.locator('#build tbody tr').count()) === 0, 'another size system starts afresh'); await p.locator('#sys').scrollIntoViewIfNeeded(); await shot('variant-3-numeric')
    await p.selectOption('#sys', 'سنی'); for (const i of [0, 1, 2]) await p.click(`#build [data-s] >> nth=${i}`)
    await p.click('#pub'); must(!(await p.isVisible('.modal .dots')), 'a complete product can be published'); await p.evaluate(() => scrollTo(0, 0)); await shot('product-4-published')
    await go('basics/sizes'); await quiet(); await shot('variant-4-size-systems', true)

    // 3. collection that fills itself
    await go('categories/collections'); await quiet(); await p.click('tbody .link >> nth=2'); await shot('collection-rule'); await p.keyboard.press('Escape')

    // 4. stock and stocktaking
    await go('inventory'); await shot('stock-1-list')
    await p.click('[data-act] >> nth=0'); await p.fill('.modal [name=n]', '۲۵'); await p.fill('.modal [name=w]', 'شمارش دوباره‌ی قفسه‌ی ۲'); await shot('stock-2-adjust'); await p.click('.modal .primary'); await quiet()
    await go('inventory/log'); await shot('stock-3-history')
    await go('stocktake'); await shot('stock-4-count'); await p.click('#end'); await p.click('.modal .primary')
    must((await p.textContent('.modal .err')).includes('شمارش دوباره'), 'a line that moved must be counted again'); await shot('stock-5-count-again')
    must(!errs.length, errs.join()); console.log(fs.readdirSync(OUT).length + ' pictures, every step worked')
  } finally { await b.close() }
})().catch((e) => { console.log('FAIL', String(e.message).split('\n').slice(0, 3).join(' ')); process.exit(1) })
