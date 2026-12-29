import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../../src/app.js'
import { capture, startApp, testEnv } from '../helpers/app.js'
import { LabModule } from '../helpers/lab.module.js'

const statuses = async (n: number, one: (i: number) => PromiseLike<{ status: number }>) => (await Promise.all(Array.from({ length: n }, (_, i) => one(i)))).map((r) => r.status)
const count = (list: number[], s: number) => list.filter((x) => x === s).length
const withApps = async (envs: Record<string, string>[], fn: (urls: string[]) => Promise<void>) => {
  const apps = await Promise.all(envs.map((e) => startApp(e, { imports: [LabModule] })))
  try { await fn(apps.map((a) => a.url)) } finally { await Promise.all(apps.map((a) => a.app.close())) }
}
const prefix = () => `fes:test:${Math.random().toString(36).slice(2, 10)}:`

describe('distributed rate limiting', () => {
  it('two API processes share one counter', async () => {
    const e = { REDIS_KEY_PREFIX: prefix(), RATE_LIMIT_PER_MINUTE: '20' }
    await withApps([e, e], async (urls) => {
      const s = await statuses(50, (i) => request(urls[i % 2]!).get('/api/v1/meta'))
      expect([count(s, 200), count(s, 429)]).toEqual([20, 30])
      const r = await request(urls[0]!).get('/api/v1/meta').expect(429)
      expect(r.body.code).toBe('RATE_LIMITED')
      expect(Number(r.headers['retry-after'])).toBeGreaterThan(0)
      expect(r.headers['x-request-id']).toMatch(/^req_/)
      expect(r.body.requestId).toBe(r.headers['x-request-id'])
    })
  })
  it('a request refused by the baseline limit is in the log with its id', async () => {
    const log = capture()
    const { app, url } = await startApp({ RATE_LIMIT_PER_MINUTE: '1' }, { logStream: log.stream })
    try {
      await request(url).get('/nope').expect(404)
      const r = await request(url).get('/nope').expect(429)
      await new Promise((ok) => setTimeout(ok, 50))
      const line = log.text().split('\n').find((l) => l.includes(r.headers['x-request-id'] as string))
      expect(JSON.parse(line!)).toMatchObject({ level: 'warn', req: { method: 'GET', path: '/nope' }, res: { statusCode: 429 } })
    } finally { await app.close() }
  })
  it('also counts unknown paths, but never blocks the liveness check', () => withApps([{ RATE_LIMIT_PER_MINUTE: '2' }], async ([url]) => {
    await statuses(2, () => request(url!).get('/nope'))
    await request(url!).get('/nope').expect(429)
    await request(url!).get('/health/live').expect(200)
  }))
  it('reading the goods has a budget of its own; using it up neither closes the rest nor opens it', () => withApps([{ RATE_LIMIT_PER_MINUTE: '3', SHOP_READS_PER_10_SECONDS: '8' }], async ([url]) => {
    const paths = ['products', 'products/none', 'products/none/related', 'categories', 'collections', 'collections/none', 'redirects?from=/x', 'shop-texts']
    const s = await statuses(16, (i) => request(url!).get(`/api/v1/${paths[i % 8]}`)); expect(count(s, 429)).toBe(8)
    const r = await request(url!).get('/api/v1/products').expect(429); expect(Number(r.headers['retry-after'])).toBeLessThanOrEqual(10)
    // Everything else counts together and small: other methods, the panel, sign-in, and paths that only look like the shop.
    const others = [() => request(url!).post('/api/v1/products'), () => request(url!).get('/api/v1/admin/products'), () => request(url!).post('/api/v1/admin/auth/login'), () => request(url!).get('/api/v1/productsx'), () => request(url!).get('/api/v2/products'), () => request(url!).post('/api/v1/auth/otp/request')]
    expect(count(await statuses(6, (i) => others[i]!()), 429)).toBe(3)
  }))
  it('X-Forwarded-For is ignored unless a proxy is configured', async () => {
    await withApps([{ RATE_LIMIT_PER_MINUTE: '3' }], async ([url]) => expect(count(await statuses(6, (i) => request(url!).get('/api/v1/meta').set('X-Forwarded-For', `9.9.9.${i}`)), 429)).toBe(3))
    await withApps([{ RATE_LIMIT_PER_MINUTE: '3', TRUST_PROXY_HOPS: '1' }], async ([url]) => {
      expect(count(await statuses(6, (i) => request(url!).get('/api/v1/meta').set('X-Forwarded-For', `9.9.9.${i}`)), 200)).toBe(6)
      // The client adds its own value; the trusted proxy appends the real address last.
      expect(count(await statuses(6, (i) => request(url!).get('/api/v1/meta').set('X-Forwarded-For', `8.8.8.${i}, 7.7.7.7`)), 429)).toBe(3)
    })
  })
  it('a sensitive route has its own lower limit', () => withApps([{}], async ([url]) => expect(count(await statuses(10, () => request(url!).get('/api/v1/lab/sensitive')), 200)).toBe(3)))
  it('without Redis browsing continues and sensitive routes refuse', async () => {
    const dead = new URL(process.env.REDIS_URL!); dead.port = '1'
    await withApps([{ REDIS_URL: dead.toString() }], async ([url]) => {
      await request(url!).get('/api/v1/meta').expect(200)
      await request(url!).get('/api/v1/lab/sensitive').expect(503)
    })
  })
})

it('refuses to start with a database role that can change the schema', async () => {
  const log = capture()
  await expect(createApp(testEnv({ DATABASE_URL: process.env.MIGRATE_DATABASE_URL! }), { logStream: log.stream }).then((a) => a.init())).rejects.toThrow(/runtime role/)
})
