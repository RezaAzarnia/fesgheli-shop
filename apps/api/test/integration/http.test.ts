import type { NestExpressApplication } from '@nestjs/platform-express'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { buildOpenApi } from '../../src/app.js'
import { PrismaService } from '../../src/infra/prisma.service.js'
import { startApp } from '../helpers/app.js'

let app: NestExpressApplication
let url: string
beforeAll(async () => { ({ app, url } = await startApp()) })
afterAll(() => app.close())

describe('health', () => {
  it('live', () => request(url).get('/health/live').expect(200, { status: 'ok' }))
  it('ready checks both dependencies', () => request(url).get('/health/ready').expect(200, { status: 'ok', database: 'up', redis: 'up' }))

  const dead = (name: 'DATABASE_URL' | 'REDIS_URL') => { const u = new URL(process.env[name]!); u.port = '1'; return { [name]: u.toString() } }
  it.each([['DATABASE_URL', { database: 'down', redis: 'up' }], ['REDIS_URL', { database: 'up', redis: 'down' }]] as const)('starts, stays live and reports not ready without %s', async (name, state) => {
    const other = await startApp(dead(name))
    try {
      await request(other.url).get('/health/live').expect(200)
      await request(other.url).get('/health/ready').expect(503, { status: 'unavailable', ...state })
    } finally { await other.app.close() }
  })
})

describe('versioning and documentation', () => {
  it('serves v1 under /api/v1 only', async () => {
    await request(url).get('/api/v1/meta').expect(200, { name: 'fesgheli-api', apiVersion: '1' })
    await request(url).get('/api/meta').expect(404)
    await request(url).get('/api/v2/meta').expect(404)
  })
  it('describes its routes', () => expect(Object.keys(buildOpenApi(app).paths).sort()).toEqual(expect.arrayContaining(['/api/v1/auth/otp/request', '/api/v1/admin/auth/login', '/api/v1/meta', '/health/live', '/health/ready'])))
  it('serves Swagger only when enabled', async () => {
    await request(url).get('/api/docs-json').expect(200)
    const off = await startApp({ SWAGGER_ENABLED: 'false' })
    try { for (const p of ['/api/docs', '/api/docs-json', '/api/docs-yaml', '/api/docs/swagger-ui-init.js']) await request(off.url).get(p).expect(404) } finally { await off.app.close() }
  })
})

it('serves 60 parallel queries through a pool of 5', async () => {
  const small = await startApp({ DB_POOL_MAX: '5' })
  try {
    const db = small.app.get(PrismaService)
    expect(await Promise.all(Array.from({ length: 60 }, () => db.province.count()))).toHaveLength(60)
  } finally { await small.app.close() }
})

it('closes its connections on shutdown', async () => {
  const one = await startApp()
  await one.app.get(PrismaService).province.count()
  await one.app.close()
  await expect(fetch(`${one.url}/health/live`)).rejects.toThrow()
})
