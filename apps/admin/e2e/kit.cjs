// What flow.cjs and pages.cjs share: a browser, steps that say what failed, codes of the authenticator.
const { createHmac } = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), browsers = require('playwright-core')
const OUT = path.join(__dirname, 'artifacts'); fs.mkdirSync(OUT, { recursive: true })
const own = { firefox: browsers.firefox, webkit: browsers.webkit }[process.env.BROWSER]
const launch = () => own ? own.launch() : browsers.chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })

function base32(s) { let bits = '', out = []; for (const c of s.replace(/\s/g, '')) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0'); for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out) }
/** One phone. The server takes every step once and allows one step of clock difference: three codes need no waiting, a fourth does. */
class Phone {
  constructor(secret) { this.key = base32(secret); this.last = 0 }
  async code() {
    const now = () => Math.floor(Date.now() / 30000)
    const step = Math.max(this.last + 1, now() - 1)
    while (step > now() + 1) await new Promise((r) => setTimeout(r, 500))
    this.last = step
    const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(step))
    const h = createHmac('sha1', this.key).update(n).digest(), o = h[19] & 15
    return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
  }
}

const problems = []
/** A page whose every error counts. Expected refusals (a wrong sign-in, a conflict) are only the browser's own line about a status. */
function watch(page, name) {
  page.setDefaultTimeout(10_000)
  page.on('pageerror', (e) => problems.push(`${name}: ${e}`))
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource: the server responded with a status of 4\d\d/.test(m.text())) problems.push(`${name}: ${m.text()}`) })
  page.on('response', (r) => { if (r.status() >= 500) problems.push(`${name}: ${r.status()} ${r.url()}`) })
  return page
}
async function steps(list, { limit = 240_000 } = {}) {
  let bad = 0; const from = Date.now(), stop = setTimeout(() => { console.log(`FAIL  the whole run took more than ${limit} ms`); process.exit(2) }, limit)
  for (const [name, fn] of list) {
    const t = Date.now(), seen = problems.length
    try { await fn(); if (problems.length > seen) throw new Error(problems.slice(seen).join(' | ')); console.log(`PASS  ${name} (${Date.now() - t} ms)`) } catch (e) {
      bad++; console.log(`FAIL  ${name}\n  → ${String(e.message ?? e).split('\n').filter((l) => l.trim()).slice(0, 6).join(' | ')}`)
      if (steps.page) await steps.page().screenshot({ path: path.join(OUT, 'failure.png') }).catch(() => {})
      if (list.stopAtFirst) break
    }
  }
  clearTimeout(stop); console.log(`${bad ? 'FAILED' : 'passed'} in ${Math.round((Date.now() - from) / 1000)} s`)
  return bad === 0
}
const expect = (x, text) => { if (!x) throw new Error(text) }
/** Takes away exactly one line that a step has caused on purpose; it must be there. */
const expected = (re) => { const i = problems.findIndex((p) => re.test(p)); expect(i >= 0, `expected ${re}`); problems.splice(i, 1) }
module.exports = { expected, launch, Phone, watch, steps, expect, OUT }
