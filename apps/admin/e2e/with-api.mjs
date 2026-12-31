// The panel in a real browser, on the real server:  node apps/admin/e2e/with-api.mjs [--stay]
// Needs the built API and an EMPTY test database. Starts an API, a worker, the built panel and the storefront of its own beside those of development,
// makes the first owner with the command of the server, runs flow.cjs, orders.cjs, business.cjs and pages.cjs, and stops what it started.
// --stay: no pages, everything stays open after the flow, to look at it. Ctrl+C ends it.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEnvFile } from 'node:process'
import { fileURLToPath } from 'node:url'

const admin = fileURLToPath(new URL('..', import.meta.url)), api = join(admin, '..', 'api'), front = join(admin, '..', '..', 'front'), stay = process.argv.includes('--stay')
const settings = process.env.FESGHELI_TEST_ENV
if (settings && existsSync(settings)) loadEnvFile(settings)
if (process.env.NODE_ENV !== 'test' || !new URL(process.env.DATABASE_URL ?? 'x:').pathname.endsWith('_test')) throw new Error('only for the test database')
delete process.env.MIGRATE_DATABASE_URL // the API refuses to start with it
const API = 3115, PANEL = 3116, SHOP = 3117, work = mkdtempSync(join(process.env.FESGHELI_TMP ?? tmpdir(), 'panel-')), media = join(work, 'media'), dist = join(work, 'dist'); mkdirSync(media)
// The panel is opened as "localhost": a browser keeps the Secure cookies of an address without TLS only there.
// Every run counts its own sign-ins: the limits stay as they are, and the counters of the run before do not refuse this one. They expire by themselves.
const env = { ...process.env, REDIS_KEY_PREFIX: `${process.env.REDIS_KEY_PREFIX ?? 'fes:test:'}panel${process.pid}:`, MEDIA_ROOT: media, PORT: String(API), HOST: '127.0.0.1', LOG_LEVEL: 'warn', RATE_LIMIT_PER_MINUTE: '10000', SHOP_READS_PER_10_SECONDS: '10000', PAYMENT_PROVIDER: 'sandbox', SMS_PROVIDER: 'sandbox', SMS_SANDBOX_FILE: join(work, 'sms.log'), CORS_ORIGINS: `http://127.0.0.1:${SHOP}`, ADMIN_ORIGINS: `http://localhost:${PANEL}`, API_URL: `http://127.0.0.1:${API}`, PANEL: `http://localhost:${PANEL}`, SHOP: `http://127.0.0.1:${SHOP}`, VITE_CACHE_DIR: join(work, 'vite'), STATE_FILE: join(work, 'state.json') }
const started = []
const start = (cwd, name, more, ...args) => { const log = join(work, `${name}.log`), out = openSync(log, 'w'), p = spawn(process.execPath, args, { cwd, env: { ...env, ...more }, stdio: ['ignore', out, out] }); started.push({ p, log, name }); return p }
const step = (cwd, more, ...args) => spawnSync(process.execPath, args, { cwd, env: { ...env, ...more }, stdio: 'inherit' }).status === 0
const quiet = (cwd, ...args) => { const r = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' }); if (r.status) throw new Error(`${args[0]}: ${r.stderr}${r.stdout}`); return r.stdout }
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
  for (const p of [API, PANEL, SHOP]) await free(p)
  quiet(api, 'dist/catalog/starter-cli.js')
  const link = quiet(api, 'dist/staff/create-owner-cli.js', '--email', 'owner@shop.example', '--name', 'مالک آزمایشی').split('\n').find((l) => l.startsWith('http')), vite = join(admin, 'node_modules/vite/bin/vite.js')
  quiet(admin, vite, 'build', '--outDir', dist, '--logLevel', 'warn')
  const a = start(api, 'api', {}, 'dist/main.js'); start(api, 'worker', {}, 'dist/worker.js')
  const p = start(admin, 'panel', {}, vite, 'preview', '--bypass-lock', '--outDir', dist, '--port', String(PANEL), '--strictPort'), s = start(front, 'shop', { VITE_CACHE_DIR: join(work, 'vite-shop') }, 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(SHOP), '--strictPort')
  await ready(`${env.API_URL}/health/ready`, a); await Promise.all([ready(`http://127.0.0.1:${PANEL}/`, p), ready(`${env.SHOP}/`, s)])
  ok = step(admin, { SETUP_LINK: link }, 'e2e/flow.cjs') && step(admin, {}, 'e2e/orders.cjs') && step(admin, {}, 'e2e/business.cjs')
  if (stay) { process.stdout.write(`the panel: ${env.PANEL}\n`); await new Promise((r) => { process.once('SIGINT', r); process.once('SIGTERM', r) }) } else if (ok) ok = step(admin, {}, 'e2e/pages.cjs')
} catch (e) { process.stderr.write(`${e.message}\n`); ok = false } finally {
  for (const { p, log, name } of started.reverse()) {
    if (!ok) process.stderr.write(`--- ${name}\n${readFileSync(log, 'utf8').slice(-3000)}\n`)
    if (p.exitCode === null) await new Promise((r) => { p.once('exit', r); p.kill() })
  }
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) // only the folder this run made; the sign-in of the test lies in it
}
process.exit(ok ? 0 : 1)
