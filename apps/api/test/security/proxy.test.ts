// The API behind a reverse proxy, with production settings. The proxy adds the real address last, as Nginx does with $proxy_add_x_forwarded_for.
import { createServer, request as forward, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isKnownProxy, trustProxy } from '../../src/common/proxy.js'
import { capture, startApp } from '../helpers/app.js'

/** 127.0.0.2 is this computer too, so the API can tell the proxy from everyone else. */
const PROXY = '127.0.0.2'
const production = { NODE_ENV: 'production', CORS_ORIGINS: 'https://shop.example', ADMIN_ORIGINS: 'https://admin.example', SMS_PROVIDER: 'none', PAYMENT_PROVIDER: 'none', SWAGGER_ENABLED: 'false', TRUST_PROXY_HOPS: '1', TRUSTED_PROXIES: PROXY, OTP_PUZZLE_BITS: '16', RATE_LIMIT_PER_MINUTE: '5' }
const log = capture()
let app: NestExpressApplication, api: string, proxy: Server, front: string
/** The visitor's address, as the proxy sees it. */
let visitor = '203.0.113.1', sendsAddress = true
beforeAll(async () => {
  ({ app, url: api } = await startApp(production, { logStream: log.stream }))
  proxy = createServer((req, res) => {
    const headers = { ...req.headers }
    if (sendsAddress) headers['x-forwarded-for'] = [req.headers['x-forwarded-for'], visitor].filter(Boolean).join(', ')
    req.pipe(forward(`${api}${req.url}`, { method: req.method, headers, localAddress: PROXY }, (r) => { res.writeHead(r.statusCode!, r.headers); r.pipe(res) }))
  })
  await new Promise<void>((ok) => proxy.listen(0, '127.0.0.1', ok))
  front = `http://127.0.0.1:${(proxy.address() as AddressInfo).port}`
})
afterAll(async () => { await new Promise((ok) => proxy.close(ok)); await app.close() })
const get = (headers: Record<string, string> = {}) => request(front).get('/api/v1/meta').set(headers)

describe('behind a reverse proxy', () => {
  it('limits each visitor by itself', async () => {
    const seen: number[] = []
    for (visitor of ['203.0.113.10', '203.0.113.11']) for (let i = 0; i < 7; i++) seen.push((await get()).status)
    expect(seen).toEqual([200, 200, 200, 200, 200, 429, 429, 200, 200, 200, 200, 200, 429, 429])
  })
  it('a visitor cannot invent another address, however the header is written', async () => {
    visitor = '203.0.113.20'
    const forged = ['1.1.1.1', '2.2.2.2, 3.3.3.3', PROXY, `4.4.4.4, ${PROXY}`, '::ffff:5.5.5.5', 'unknown', '"><script>', '6.6.6.6'], s: number[] = []
    for (const f of forged) s.push((await get({ 'X-Forwarded-For': f, 'X-Real-IP': f, Forwarded: `for=${f}` })).status)
    expect(s).toEqual([200, 200, 200, 200, 200, 429, 429, 429])
  })
  it('the log names the visitor, not the proxy and not the invention', async () => {
    visitor = '203.0.113.30'
    const id = (await get({ 'X-Forwarded-For': '9.9.9.9' })).headers['x-request-id']
    await new Promise((ok) => setTimeout(ok, 50))
    expect(JSON.parse(log.text().split('\n').find((l) => l.includes(id as string))!).req.ip).toBe('203.0.113.30')
  })
  it('refuses whoever goes around the proxy, with an id and a log line', async () => {
    const r = await request(api).get('/api/v1/meta').set('X-Forwarded-For', '203.0.113.40')
    expect([r.status, r.body.code]).toEqual([403, 'PROXY_REQUIRED'])
    await new Promise((ok) => setTimeout(ok, 50))
    expect(log.text()).toContain(r.headers['x-request-id'] as string)
  })
  it('refuses when the proxy does not say who the visitor is: a wrong setting is seen at once', async () => {
    sendsAddress = false
    try { expect((await get()).status).toBe(403) } finally { sendsAddress = true }
  })
  it('health checks from inside still work', async () => { await request(api).get('/health/live').expect(200); await request(api).get('/health/ready').expect(200) })
})

describe('which proxies are believed', () => {
  it('only as many steps as configured, and only from the list', () => {
    const t = trustProxy({ TRUST_PROXY_HOPS: 2, TRUSTED_PROXIES: ['10.0.5.0/24', 'fd00:1::/64'] }) as (a: string | undefined, i: number) => boolean
    expect([t('10.0.5.9', 0), t('::ffff:10.0.5.9', 1), t('fd00:1::7', 1), t('10.0.5.9', 2), t('10.0.6.9', 0), t(undefined, 0), t('x', 0)]).toEqual([true, true, true, false, false, false, false])
  })
  it('nobody without a list', () => expect(isKnownProxy([])('127.0.0.1')).toBe(false))
})
