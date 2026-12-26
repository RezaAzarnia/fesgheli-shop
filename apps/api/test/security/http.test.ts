import { connect } from 'node:net'
import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { capture, startApp } from '../helpers/app.js'
import { LabModule } from '../helpers/lab.module.js'

const ORIGIN = 'http://localhost:3102'
const ID = '3f0c2a52-6b1e-4d1c-9a51-0f5b7a3f8f11'
const order = (over: object = {}) => ({ note: 'x', items: [{ variantId: ID, qty: 1 }], ...over })
const log = capture()
let app: NestExpressApplication
let url: string
beforeAll(async () => { ({ app, url } = await startApp({ CORS_ORIGINS: ORIGIN, REQUEST_TIMEOUT_MS: '700' }, { imports: [LabModule], logStream: log.stream })) })
afterAll(() => app.close())
const post = (body: string | object, type = 'application/json') => request(url).post('/api/v1/lab/order').set({ 'Content-Type': type, Origin: ORIGIN }).send(body)

/** Sends exact bytes, which HTTP clients would normalise. */
const raw = (bytes: string, keepOpenMs = 1500) => new Promise<{ text: string; ms: number }>((resolve) => {
  const t = Date.now(); let text = ''
  const s = connect(Number(new URL(url).port), '127.0.0.1', () => s.write(bytes))
  s.on('data', (d) => { text += d }).on('error', () => undefined).on('close', () => resolve({ text, ms: Date.now() - t }))
  setTimeout(() => s.destroy(), keepOpenMs).unref()
})

describe('headers', () => {
  it('are set on success and on errors', async () => {
    for (const p of ['/health/live', '/api/v1/none']) {
      const { headers } = await request(url).get(p)
      expect(headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' })
      expect(headers['content-security-policy']).toContain("default-src 'none'")
      expect(headers['x-powered-by']).toBeUndefined()
      expect(headers['x-request-id']).toMatch(/^req_/)
    }
  })
  it('every refused request has an id, also in the body, and exactly one log line', async () => {
    const seen: [string, string, number][] = []
    const add = (r: request.Response) => { expect(r.body.requestId ?? r.headers['x-request-id']).toBe(r.headers['x-request-id']); seen.push([r.headers['x-request-id'] as string, r.request.method, r.status]) }
    add(await post(order({ isPaid: true })).expect(422)) // validation
    add(await post('{"note":').expect(400)) // JSON parser
    add(await post('a=1', 'text/plain').expect(415)) // content type
    add(await post({ note: 'x'.repeat(101 * 1024), items: [] }).expect(413)) // size
    add(await request(url).get('/api/v1/none').expect(404))
    add(await request(url).get('/api/v1/lab/slow').expect(503)) // timeout
    add(await request(url).options('/api/v1/meta').set({ Origin: ORIGIN, 'Access-Control-Request-Method': 'GET' }).expect(204)) // answered by CORS
    for (let i = 0; i < 3; i++) await request(url).get('/api/v1/lab/sensitive').expect(200)
    add(await request(url).get('/api/v1/lab/sensitive').expect(429)) // guard
    await new Promise((r) => setTimeout(r, 100))
    const lines = log.text().trim().split('\n').map((l) => JSON.parse(l) as { req?: { id: string; method: string }; res?: { statusCode: number } })
    for (const [id, method, status] of seen) {
      expect(id).toMatch(/^req_[\w-]{12}$/)
      const mine = lines.filter((l) => l.req?.id === id && l.res)
      expect(mine).toHaveLength(1)
      expect([mine[0]!.req!.method, mine[0]!.res!.statusCode]).toEqual([method, status])
    }
    expect(new Set(seen.map(([id]) => id)).size).toBe(seen.length)
  })
  it('requests that Node cannot parse are answered with an id and logged without their content', async () => {
    for (const [bytes, status] of [['GET / HTTP/1.1\r\nHost: x\r\nX-A: ' + '09123456789'.repeat(2_000) + '\r\n\r\n', 431], ['NOT HTTP 09123456789\r\n\r\n', 400]] as const) {
      const { text } = await raw(bytes)
      expect(text).toMatch(new RegExp(`^HTTP/1\\.1 ${status}`))
      const id = /X-Request-Id: (req_[\w-]+)/.exec(text)?.[1]
      expect(id).toBeDefined()
      expect(log.text()).toContain(`"requestId":"${id}"`)
    }
    expect(log.text()).not.toContain('0912')
  })
  it('requests that Node would answer or drop by itself have an id and a log line too', async () => {
    for (const [bytes, status] of [['GET /health/live HTTP/1.1\r\nConnection: close\r\n\r\n', 400], ['GET /health/live HTTP/1.1\r\nHost: x\r\nExpect: 09123456789\r\nConnection: close\r\n\r\n', 417], ['CONNECT x:443 HTTP/1.1\r\nHost: x\r\n\r\n', 405]] as const) {
      const { text } = await raw(bytes)
      expect(text).toMatch(new RegExp(`^HTTP/1\\.1 ${status}`))
      const id = /X-Request-Id: (req_[\w-]+)/.exec(text)?.[1]
      expect(id).toBeDefined()
      expect(log.text().split('\n').filter((l) => l.includes(id!))).toHaveLength(1)
    }
    // Rubbish behind a running request: no second answer on that connection, but a line of its own.
    await raw('GET /api/v1/lab/slow HTTP/1.1\r\nHost: x\r\n\r\nNOT HTTP\r\n\r\n')
    expect(log.text()).toContain('unreadable request, connection closed')
  })
  it('a refused client that never closes its side holds neither the socket nor the shutdown', async () => {
    const own = capture()
    const other = await startApp({}, { logStream: own.stream })
    const clients = ['CONNECT x:443 HTTP/1.1\r\nHost: x\r\n\r\n', 'NOT HTTP\r\n\r\n'].flatMap((bytes) => Array.from({ length: 5 }, () => {
      const c = connect({ port: Number(new URL(other.url).port), host: '127.0.0.1', allowHalfOpen: true }, () => { c.write(bytes); setTimeout(() => c.write('MORE RUBBISH\r\n\r\n'), 100) })
      return c.on('error', () => undefined).on('data', () => undefined)
    }))
    try {
      await new Promise((r) => setTimeout(r, 300))
      const t = Date.now()
      await other.app.close()
      expect(Date.now() - t).toBeLessThan(3_000)
      expect(own.text().split('\n').filter((l) => l.includes('unreadable'))).toHaveLength(10) // one line each
    } finally { clients.forEach((c) => c.destroy()) }
  })
  it('a client cannot choose the request id', async () => expect((await request(url).get('/health/live').set('X-Request-Id', 'evil')).headers['x-request-id']).not.toBe('evil'))
})

describe('CORS', () => {
  it('allows the listed origin', async () => {
    const r = await request(url).options('/api/v1/meta').set({ Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' })
    expect(r.headers).toMatchObject({ 'access-control-allow-origin': ORIGIN, 'access-control-allow-credentials': 'true' })
  })
  it.each(['https://evil.test', 'null', `${ORIGIN}.evil.test`, 'http://localhost:31020', 'https://localhost:3102', 'file://'])('gives nothing to %s', async (origin) => {
    for (const r of [await request(url).get('/api/v1/meta').set('Origin', origin), await request(url).options('/api/v1/meta').set({ Origin: origin, 'Access-Control-Request-Method': 'GET' })]) expect(r.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('request validation', () => {
  it('accepts a valid body', () => post(order()).expect(200, order()))
  it.each([
    ['unknown field', order({ isPaid: true }), 'isPaid', 'UNKNOWN_FIELD'],
    ['unknown nested field', order({ items: [{ variantId: ID, qty: 1, price: 1 }] }), 'items.0.price', 'UNKNOWN_FIELD'],
    ['price and role', order({ totalIrr: 1, role: 'owner' }), 'totalIrr', 'UNKNOWN_FIELD'],
    ['text instead of a number', order({ items: [{ variantId: ID, qty: '1' }] }), 'items.0.qty', 'MAX'],
    ['negative quantity', order({ items: [{ variantId: ID, qty: -1 }] }), 'items.0.qty', 'MIN'],
    ['fraction', order({ items: [{ variantId: ID, qty: 1.5 }] }), 'items.0.qty', 'IS_INT'],
    ['object instead of text', order({ note: { $gt: '' } }), 'note', ''],
    ['too many items', order({ items: Array(6).fill({ variantId: ID, qty: 1 }) }), 'items', 'ARRAY_MAX_SIZE'],
  ])('422 for %s', async (_n, body, field, code) => {
    const r = await post(body).expect(422)
    expect(r.body.code).toBe('VALIDATION_FAILED')
    const hit = r.body.errors.find((e: { field: string }) => e.field === field)
    expect(hit).toBeDefined()
    if (code === 'UNKNOWN_FIELD') expect(hit.code).toBe(code)
  })
  it('does not echo the rejected value', async () => expect((await post(order({ note: '<script>'.repeat(20) })).expect(422)).text).not.toContain('script'))
  it('cannot pollute prototypes', async () => {
    await post(`{"note":"x","items":[],"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}}}`)
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined()
  })
  it('SQL text in a parameter stays text', async () => {
    for (const q of ["' OR 1=1 --", "x'; DROP TABLE provinces; --"]) await request(url).get('/api/v1/lab/search').query({ q }).expect(200, { rows: [] })
    await request(url).get('/api/v1/lab/search').query({ q: 'x' }).expect(200)
  })
})

describe('malformed and oversized requests', () => {
  it('bad JSON is 400 without parser details', async () => { const r = await post('{"note":').expect(400); expect(r.body.code).toBe('BAD_REQUEST'); expect(r.text).not.toMatch(/JSON|position|Unexpected/) })
  it('other content types are 415', async () => { for (const t of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'application/xml']) await post('a=1', t).expect(415) })
  it('a large body is 413', () => post({ note: 'x'.repeat(101 * 1024), items: [] }).expect(413))
  it('a large chunked body without a length is 413', async () => {
    const chunk = `4000\r\n${'x'.repeat(0x4000)}\r\n`
    expect((await raw(`POST /api/v1/lab/order HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n${chunk.repeat(8)}0\r\n\r\n`)).text).toMatch(/^HTTP\/1\.1 413/)
  })
  it.each(['//', '//evil.test/x', '/%', '/%E0%A4%A', '/../../etc/passwd', '/api/v1/meta/%2e%2e%2f', '/%00'])('GET %s gets a 4xx and the process stays alive', async (path) => {
    expect((await raw(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)).text).toMatch(/^HTTP\/1\.1 4\d\d/)
    await request(url).get('/health/live').expect(200)
  })
  it('huge headers are refused', async () => expect((await raw(`GET / HTTP/1.1\r\nHost: x\r\nX-A: ${'a'.repeat(20_000)}\r\n\r\n`)).text).toMatch(/^HTTP\/1\.1 431/))
  it('conflicting lengths (request smuggling) are refused', async () => expect((await raw('POST /api/v1/lab/order HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nContent-Length: 4\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n')).text).toMatch(/^HTTP\/1\.1 400/))
})

describe('timeouts', () => {
  it('a slow handler is answered in bounded time', async () => { const t = Date.now(); const r = await request(url).get('/api/v1/lab/slow').expect(503); expect(r.body.code).toBe('REQUEST_TIMEOUT'); expect(Date.now() - t).toBeLessThan(2_500) })
  it('a client that never finishes its headers is disconnected', async () => { const r = await raw('GET / HTTP/1.1\r\nHost: x\r\nX-Slow: ', 12_000); expect(r.ms).toBeLessThan(8_000) })
})

describe('errors do not leak', () => {
  it.each(['crash', 'db-error'])('%s', async (path) => {
    const r = await request(url).get(`/api/v1/lab/${path}`).expect(500)
    expect(r.headers['content-type']).toContain('application/problem+json')
    expect(r.body).toEqual({ type: 'about:blank', status: 500, code: 'INTERNAL', title: 'Something went wrong', requestId: r.headers['x-request-id'] })
  })
  it('404 does not repeat the path', async () => expect((await request(url).get('/api/v1/secret-path')).text).not.toContain('secret-path'))
})

it('logs contain no secret or personal data, but keep what is needed to trace a request', async () => {
  const res = await request(url).get('/api/v1/lab/search?q=x&code=54321&phone=09123456789').set({ Cookie: 'sid=COOKIEVALUE', Authorization: 'Bearer AUTHVALUE', 'X-Api-Key': 'KEYVALUE' })
  await request(url).get('/api/v1/lab/crash')
  await request(url).get('/api/v1/lab/leak')
  await request(url).get('/api/v1/lab/customers/989123456789')
  await post({ note: 'BODYVALUE', items: [], password: 'PASSVALUE' })
  await new Promise((r) => setTimeout(r, 100))
  const text = log.text()
  expect(text).toContain(res.headers['x-request-id'])
  expect(text).toContain('/api/v1/lab/search')
  expect(text).toContain('unhandled error')
  for (const s of ['LEAKVALUE', '912345', '9123456', '654321', '54321', '09123456789', 'COOKIEVALUE', 'AUTHVALUE', 'KEYVALUE', 'BODYVALUE', 'PASSVALUE', 'hunter2', new URL(process.env.DATABASE_URL!).password, new URL(process.env.REDIS_URL!).password]) expect(text).not.toContain(s)
  for (const line of text.trim().split('\n')) expect(() => JSON.parse(line)).not.toThrow()
})
