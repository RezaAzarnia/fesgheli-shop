import { describe, expect, it } from 'vitest'
import { parseEnv } from '../../src/config/env.js'

const pw = 'k3'.repeat(16)
const good = { NODE_ENV: 'development', DATABASE_URL: `postgresql://app:${pw}@127.0.0.1:5434/fesgheli_dev`, REDIS_URL: `redis://:${pw}@127.0.0.1:6381/0`, REDIS_KEY_PREFIX: 'fes:dev:', AUTH_SECRET: '0123456789abcdef'.repeat(4), DATA_ENCRYPTION_KEY: 'fedcba9876543210'.repeat(4) }
const prod = { ...good, NODE_ENV: 'production', CORS_ORIGINS: 'https://shop.example', ADMIN_ORIGINS: 'https://admin.example', TRUST_PROXY_HOPS: '1' }

describe('environment', () => {
  it('uses safe defaults', () => expect(parseEnv(good)).toMatchObject({ HOST: '127.0.0.1', SWAGGER_ENABLED: false, TRUST_PROXY_HOPS: 0, CORS_ORIGINS: [], ADMIN_ORIGINS: [], SMS_PROVIDER: 'none', BODY_LIMIT_KB: 100 }))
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
    ['one secret for two purposes', { DATA_ENCRYPTION_KEY: good.AUTH_SECRET }, 'DATA_ENCRYPTION_KEY'],
    ['short secret', { AUTH_SECRET: 'abc123' }, 'AUTH_SECRET'],
    ['secret of zeros', { AUTH_SECRET: '0'.repeat(64) }, 'AUTH_SECRET'],
    ['shop address used for the admin', { CORS_ORIGINS: 'https://a.example', ADMIN_ORIGINS: 'https://a.example' }, 'ADMIN_ORIGINS'],
    ['unknown SMS provider', { SMS_PROVIDER: 'fake' }, 'SMS_PROVIDER'],
    ['migration role given to the API', { MIGRATE_DATABASE_URL: good.DATABASE_URL }, 'MIGRATE_DATABASE_URL'],
  ])('refuses %s', (_n, over, name) => expect(() => parseEnv({ ...good, ...over })).toThrow(name))
  it.each([
    ['Swagger', { SWAGGER_ENABLED: 'true' }],
    ['plain http origin', { CORS_ORIGINS: 'http://shop.example' }],
    ['the test SMS provider', { SMS_PROVIDER: 'sandbox' }],
    ['a file for test messages', { SMS_SANDBOX_FILE: 'x.log' }],
    ['plain http admin origin', { ADMIN_ORIGINS: 'http://admin.example' }],
    ['debug logs', { LOG_LEVEL: 'debug' }],
  ])('refuses %s in production', (_n, over) => expect(() => parseEnv({ ...prod, ...over })).toThrow('Invalid environment'))
  it('production must say how many proxies are in front', () => expect(() => parseEnv({ ...prod, TRUST_PROXY_HOPS: undefined })).toThrow('TRUST_PROXY_HOPS'))
  it('an empty value is no answer; an explicit zero is', () => { expect(() => parseEnv({ ...prod, TRUST_PROXY_HOPS: ' ' })).toThrow('TRUST_PROXY_HOPS'); expect(parseEnv({ ...prod, TRUST_PROXY_HOPS: '0' }).TRUST_PROXY_HOPS).toBe(0) })
  it('never prints a value', () => {
    let message = ''
    try { parseEnv({ ...good, DATABASE_URL: 'mysql://app:VerySecretValue99@h/d', PORT: 'VerySecretValue99' }) } catch (e) { message = (e as Error).message }
    expect(message).toContain('DATABASE_URL')
    expect(message).not.toContain('VerySecretValue99')
  })
})
