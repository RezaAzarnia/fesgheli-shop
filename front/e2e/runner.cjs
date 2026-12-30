// Minimal, hang-proof Playwright runner for the Fesgholi QA scripts.
//  - every step is logged before/after and has its own timeout
//  - suites are independent (fresh page + seeded storage), a failing step aborts only its suite
//  - failures record the step, the Playwright error (incl. selector) and a screenshot
//  - a hard wall-clock limit kills the whole run; the browser is always closed and the
//    process always exits
const browsers = require('playwright-core')
const path = require('path')
const fs = require('fs')
const customer = require('./customer.cjs')

const BASE = process.env.BASE || 'http://127.0.0.1:5173'
const SHOTS = path.join(__dirname, 'artifacts')
// BROWSER=firefox or webkit: Playwright's own build (PLAYWRIGHT_BROWSERS_PATH). Otherwise Chrome, or the program in CHROME_PATH, such as Edge.
const OTHER = { firefox: browsers.firefox, webkit: browsers.webkit }[process.env.BROWSER]
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
/** A wishlist to work with; the cart is on the server (customer.cjs). A real visitor starts with neither (suite "first-visit"). */
const SAMPLE = {
  'fesgholi:wishlist': JSON.stringify(['hazelnut-bear-romper', 'velvet-bow-party-dress', 'merino-milk-blanket', 'leather-lace-up-booties']),
}
fs.mkdirSync(SHOTS, { recursive: true })

const log = (...a) => console.log(`[${new Date().toISOString().slice(11, 19)}]`, ...a)

class AssertionFailed extends Error {}
function expect(cond, message) {
  if (!cond) throw new AssertionFailed(message)
}

function withTimeout(promise, ms, label) {
  let t
  return Promise.race([
    promise.finally(() => clearTimeout(t)),
    new Promise((_, rej) => {
      t = setTimeout(() => rej(new Error(`step timeout after ${ms}ms: ${label}`)), ms)
    }),
  ])
}

/** prepare(page): once before the suites; what it returns is given to `storage` and `session` when they are functions, and to every step as t.given. Suites with `signedIn` have the cookies of its page. */
async function run(suites, { hardLimitMs = 120000, stepTimeoutMs = 15000, prepare } = {}) {
  const results = [] // { suite, step, status, ms, error, shot }
  let browser
  let finished = false
  const started = Date.now()

  const report = (exitCode) => {
    if (finished) return
    finished = true
    console.log('\n================ E2E REPORT ================')
    for (const r of results) {
      const line = `${r.status.padEnd(5)} ${r.suite} › ${r.step} (${r.ms}ms)`
      console.log(line + (r.error ? `\n        → ${r.error}` : '') + (r.shot ? `\n        screenshot: ${r.shot}` : ''))
    }
    const pass = results.filter((r) => r.status === 'PASS').length
    const fail = results.filter((r) => r.status === 'FAIL').length
    const skip = results.filter((r) => r.status === 'SKIP').length
    console.log(`\n${pass} passed, ${fail} failed, ${skip} skipped — ${((Date.now() - started) / 1000).toFixed(1)}s`)
    process.exitCode = exitCode ?? (fail ? 1 : 0)
  }

  const hardTimer = setTimeout(async () => {
    log(`HARD LIMIT ${hardLimitMs}ms reached — aborting run`)
    results.push({ suite: 'runner', step: 'hard time limit', status: 'FAIL', ms: hardLimitMs, error: 'run exceeded hard limit' })
    report(2)
    try {
      await withTimeout(browser?.close() ?? Promise.resolve(), 5000, 'browser.close')
    } catch {}
    process.exit(2)
  }, hardLimitMs)

  try {
    browser = await withTimeout(OTHER ? OTHER.launch() : browsers.chromium.launch({ executablePath: CHROME }), 20000, 'launch browser')
    let given, cookies
    if (prepare) {
      const ctx = await browser.newContext(), page = await ctx.newPage()
      await customer.stand(page, BASE)
      given = await withTimeout(prepare(page), 30000, 'prepare')
      cookies = await ctx.storageState()
      await ctx.close()
    }
    const of = (x) => (typeof x === 'function' ? x(given) : (x ?? {}))
    for (const suite of suites) {
      const ctx = await browser.newContext({ viewport: suite.viewport ?? { width: 1440, height: 900 }, ...(suite.signedIn ? { storageState: cookies } : {}) })
      const storage = suite.empty ? {} : { ...SAMPLE, ...of(suite.storage) }
      await ctx.addInitScript(([s, session]) => { if (!sessionStorage.getItem('__seeded')) { localStorage.clear(); for (const k in s) localStorage.setItem(k, s[k]); for (const k in session) sessionStorage.setItem(k, session[k]); sessionStorage.setItem('__seeded', '1') } }, [storage, of(suite.session)])
      const page = await ctx.newPage()
      if (suite.before || !(suite.empty || suite.signedIn)) {
        await customer.stand(page, BASE)
        await withTimeout((suite.before ?? customer.fillCart)(page), 20000, `${suite.name}: before`)
      }
      page.setDefaultTimeout(5000)
      page.setDefaultNavigationTimeout(10000)
      const consoleErrors = []
      let now = '' // the step and the moment: a message without them cannot be explained later
      // The browser itself reports every 404 and every cut connection. A suite that causes them allows that one message and nothing else.
      page.on('console', (m) => m.type() === 'error' && !(suite.expectsRefusals && /Failed to load resource/.test(m.text())) && consoleErrors.push(`${now} ${new Date().toISOString().slice(14, 23)} at ${page.url()}: ${m.text()}`))
      // WebKit writes "due to access control checks" for every question that begins while its page is being left, proven with a page of three lines
      // (docs/modules/storefront-connection.md). For the shop's own address it can mean nothing else: access control is about other addresses. It is said, not hidden.
      const left = (e) => process.env.BROWSER === 'webkit' && String(e).replace('http: /', 'http://').includes(`Fetch API cannot load ${BASE}/api/v1/`) && /due to access control checks\.?$/.test(String(e))
      page.on('pageerror', (e) => left(e) ? log(`  note: ${now} a question began while its page was being left`) : consoleErrors.push(`${now}: ${e}`))
      const t = { ...makeHelpers(page), given }
      let aborted = false
      log(`SUITE ${suite.name}`)
      for (const [name, fn] of suite.steps) {
        if (aborted) {
          results.push({ suite: suite.name, step: name, status: 'SKIP', ms: 0 })
          continue
        }
        const s0 = Date.now()
        now = `«${name}»`
        log(`  → ${name}`)
        try {
          await withTimeout(Promise.resolve().then(() => fn(t, page)), stepTimeoutMs, name)
          results.push({ suite: suite.name, step: name, status: 'PASS', ms: Date.now() - s0 })
          log(`  ✓ ${name} (${Date.now() - s0}ms)`)
        } catch (e) {
          const shot = path.join(SHOTS, `${suite.name}-${results.length}.png`.replace(/[^\w.-]+/g, '_'))
          await withTimeout(page.screenshot({ path: shot }), 5000, 'failure screenshot').catch(() => {})
          const msg = String(e.message || e).split('\n').filter((l) => l.trim() && !l.includes('====')).slice(0, 3).join(' | ')
          results.push({ suite: suite.name, step: name, status: 'FAIL', ms: Date.now() - s0, error: msg, shot })
          log(`  ✗ ${name}: ${msg}`)
          aborted = !suite.continueOnFail
        }
      }
      const s0 = Date.now()
      results.push(
        consoleErrors.length
          ? { suite: suite.name, step: 'no console errors', status: 'FAIL', ms: 0, error: consoleErrors.slice(0, 3).join(' | ') }
          : { suite: suite.name, step: 'no console errors', status: 'PASS', ms: Date.now() - s0 },
      )
      await withTimeout(ctx.close(), 5000, 'context.close').catch(() => {})
    }
  } catch (e) {
    results.push({ suite: 'runner', step: 'infrastructure', status: 'FAIL', ms: 0, error: String(e.message || e).split('\n')[0] })
  } finally {
    clearTimeout(hardTimer)
    await withTimeout(browser?.close() ?? Promise.resolve(), 10000, 'browser.close').catch(() => {})
    report()
    // Never leave the process hanging on a stray handle.
    setTimeout(() => process.exit(process.exitCode ?? 0), 200).unref()
  }
}

function makeHelpers(page) {
  return {
    BASE,
    expect,
    goto: (p) => page.goto(BASE + p, { waitUntil: 'domcontentloaded' }),
    visible: async (sel, msg) => {
      await page.locator(sel).first().waitFor({ state: 'visible', timeout: 6000 }).catch(() => {
        throw new AssertionFailed(msg ?? `expected visible: ${sel}`)
      })
    },
    /** The goods on the page are those of the latest question, not the ones before it. */
    settled: () => page.locator('#shop-results [aria-busy="false"]').waitFor({ timeout: 6000 }),
    // The menu under the header folds while the page scrolls and moves everything by 48 px. A hand presses when the page stands still; a program must wait for it.
    still: async (l) => {
      await l.scrollIntoViewIfNeeded()
      await l.evaluate((e) => new Promise((done) => { let y = NaN, n = 0; const look = () => { const now = e.getBoundingClientRect().y; n = now === y ? n + 1 : 0; y = now; if (n > 15) done(); else requestAnimationFrame(look) }; look() }))
    },
    badge: (title) => page.locator(`header a[title="${title}"] span.absolute`).textContent({ timeout: 1500 }).catch(() => null),
    num: (s) => Number(String(s).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[^\d]/g, '')),
  }
}

module.exports = { run, expect, BASE, customer }
