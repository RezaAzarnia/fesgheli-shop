import { describe, expect, it } from 'vitest'
import { parseEnv } from '../../src/config/env.js'

const pw = 'k3'.repeat(16)
const good = { NODE_ENV: 'development', DATABASE_URL: `postgresql://app:${pw}@127.0.0.1:5434/fesgheli_dev`, REDIS_URL: `redis://:${pw}@127.0.0.1:6381/0`, REDIS_KEY_PREFIX: 'fes:dev:' }
const prod = { ...good, NODE_ENV: 'production', CORS_ORIGINS: 'https://shop.example' }

describe('environment', () => {
  it('uses safe defaults', () => expect(parseEnv(good)).toMatchObject({ HOST: '127.0.0.1', SWAGGER_ENABLED: false, TRUST_PROXY_HOPS: 0, CORS_ORIGINS: [], BODY_LIMIT_KB: 100 }))
  it('accepts a valid production setup', () => expect(parseEnv(prod).NODE_ENV).toBe('production'))
  it.each(Object.keys(good))('refuses to start without %s', (name) => expect(() => parseEnv({ ...good, [name]: undefined })).toThrow(name))
  it.each([
    ['default password', { DATABASE_URL: 'postgresql://app:postgres@h/d' }, 'DATABASE_URL'],
    ['short password', { DATABASE_URL: 'postgresql://app:abc123@h/d' }, 'DATABASE_URL'],
    ['placeholder password', { DATABASE_URL: 'postgresql://app:change-me-please-now-ok@h/d' }, 'DATABASE_URL'],
    ['redis without password', { REDIS_URL: 'redis://127.0.0.1:6381' }, 'REDIS_URL'],
    ['wrong protocol', { DATABASE_URL: `mysql://app:${pw}@h/d` }, 'DATABASE_URL'],
    ['wildcard origin', { CORS_ORIGINS: '*' }, 'CORS_ORIGINS'],
    ['origin with a path', { CORS_ORIGINS: 'https://a.example/x' }, 'CORS_ORIGINS'],
    ['port out of range', { PORT: '70000' }, 'PORT'],
    ['unclear boolean', { SWAGGER_ENABLED: 'yes' }, 'SWAGGER_ENABLED'],
    ['migration role given to the API', { MIGRATE_DATABASE_URL: good.DATABASE_URL }, 'MIGRATE_DATABASE_URL'],
  ])('refuses %s', (_n, over, name) => expect(() => parseEnv({ ...good, ...over })).toThrow(name))
  it.each([
    ['Swagger', { SWAGGER_ENABLED: 'true' }],
    ['plain http origin', { CORS_ORIGINS: 'http://shop.example' }],
    ['debug logs', { LOG_LEVEL: 'debug' }],
  ])('refuses %s in production', (_n, over) => expect(() => parseEnv({ ...prod, ...over })).toThrow('Invalid environment'))
  it('never prints a value', () => {
    let message = ''
    try { parseEnv({ ...good, DATABASE_URL: 'mysql://app:VerySecretValue99@h/d', PORT: 'VerySecretValue99' }) } catch (e) { message = (e as Error).message }
    expect(message).toContain('DATABASE_URL')
    expect(message).not.toContain('VerySecretValue99')
  })
})
