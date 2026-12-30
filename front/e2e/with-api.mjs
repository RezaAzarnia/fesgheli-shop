// The browser tests against the real server:  node front/e2e/with-api.mjs [--stay]
// Fills the test database, starts an API and a storefront of its own beside those of development, runs the suites, and stops what it started.
// --stay: runs no test and leaves both open, to look at the shop with goods in it. Ctrl+C ends it.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEnvFile } from 'node:process'
import { fileURLToPath } from 'node:url'

const front = fileURLToPath(new URL('..', import.meta.url)), api = join(front, '..', 'apps', 'api'), stay = process.argv.includes('--stay')
const settings = process.env.FESGHELI_TEST_ENV
if (settings && existsSync(settings)) loadEnvFile(settings)
delete process.env.MIGRATE_DATABASE_URL // the API refuses to start with it
const API = 3110, SHOP = 3112, work = mkdtempSync(join(process.env.FESGHELI_TMP ?? tmpdir(), 'storefront-')), media = join(work, 'media'); mkdirSync(media)
// All customers of this run have one address, and here the API also gives out the pictures: the ordinary limit is for one person.
const env = { ...process.env, MEDIA_ROOT: media, PORT: String(API), HOST: '127.0.0.1', LOG_LEVEL: 'warn', RATE_LIMIT_PER_MINUTE: '10000', SHOP_READS_PER_10_SECONDS: '10000', PAYMENT_PROVIDER: 'sandbox', SMS_PROVIDER: 'sandbox', SMS_SANDBOX_FILE: join(work, 'sms.log'), CORS_ORIGINS: `http://127.0.0.1:${SHOP}`, API_URL: `http://127.0.0.1:${API}`, BASE: `http://127.0.0.1:${SHOP}`, VITE_CACHE_DIR: join(work, 'vite') }
const step = (cwd, ...args) => { const r = spawnSync(process.execPath, args, { cwd, env, stdio: 'inherit' }); return r.status === 0 }
const started = []
const start = (cwd, name, ...args) => { const log = join(work, `${name}.log`), out = openSync(log, 'w'), p = spawn(process.execPath, args, { cwd, env, stdio: ['ignore', out, out] }); started.push({ p, log, name }); return p }
const free = async (port) => { if (await fetch(`http://127.0.0.1:${port}/`).then(() => true, () => false)) throw new Error(`port ${port} is in use`) }
async function ready(url, p) {
  for (let i = 0; i < 120; i++) {
    if (p.exitCode !== null) break
    if (await fetch(url).then(async (r) => { await r.text(); return r.ok }, () => false)) return
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`${url} did not come up`)
}

let ok = false
try {
  await free(API); await free(SHOP)
  if (!step(api, 'test/storefront-goods.mjs')) throw new Error('the goods could not be written')
  await ready(`http://127.0.0.1:${API}/health/ready`, start(api, 'api', 'dist/main.js'))
  await ready(`http://127.0.0.1:${SHOP}/`, start(front, 'shop', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(SHOP), '--strictPort'))
  if (stay) { process.stdout.write(`the shop with test goods: http://127.0.0.1:${SHOP}\nthe codes to sign in: ${join(work, 'sms.log')}\n`); await new Promise((r) => { process.once('SIGINT', r); process.once('SIGTERM', r) }); ok = true }
  else {
    ok = ['smoke', 'routes', 'flows'].map((s) => step(front, `e2e/${s}.cjs`)).every(Boolean)
    // First a shop that recorded nothing about itself, then one that did.
    ok = step(api, 'test/storefront-texts.mjs') && step(front, 'e2e/texts.cjs') && ok
  }
} catch (e) { process.stderr.write(`${e.message}\n`) } finally {
  for (const { p, log, name } of started) {
    if (!ok) process.stderr.write(`--- ${name}\n${readFileSync(log, 'utf8').slice(-3000)}\n`)
    if (p.exitCode === null) await new Promise((r) => { p.once('exit', r); p.kill() })
  }
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) // only the folder this run made
}
process.exit(ok ? 0 : 1)
