// Everything the backend may rely on, for ANY Redis-compatible server. Runs on Garnet locally and on Redis in CI.
// If a feature is not covered here, do not use it.
import { randomUUID } from 'node:crypto'
import type { Redis } from 'ioredis'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { WINDOW_SCRIPT } from '../../src/rate-limit/rate-limiter.js'
import { redisClient } from '../helpers/app.js'

const prefix = `fes:contract:${randomUUID().slice(0, 8)}:`
const k = (n: string) => prefix + n
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
let r: Redis
let many: Redis[]
beforeAll(async () => { r = redisClient(); many = Array.from({ length: 20 }, redisClient); await Promise.all(many.map((c) => c.ping())) })
afterAll(async () => {
  const names = ['set', 'one', 'incr', 'ttl', 'px', 'ex', 'lua', 'lua2', 'tx', 'watch', 'window', 'otp', 'otp2', 'lock', 'zq', 'stock', 'bad']
  await r.del(...names.map(k))
  for (const c of [r, ...many]) c.disconnect()
})

describe('strings and expiry', () => {
  it('SET NX PX lets exactly one of 200 callers win', async () => {
    const res = await Promise.all(Array.from({ length: 200 }, (_, i) => many[i % 20]!.set(k('one'), i, 'PX', 5_000, 'NX')))
    expect(res.filter((x) => x === 'OK')).toHaveLength(1)
  })
  it('INCR loses nothing', async () => { await Promise.all(Array.from({ length: 1_000 }, (_, i) => many[i % 20]!.incr(k('incr')))); expect(await r.get(k('incr'))).toBe('1000') })
  it('a key disappears after its TTL', async () => {
    await r.set(k('px'), '1', 'PX', 300)
    expect(await r.pttl(k('px'))).toBeGreaterThan(0)
    await wait(450)
    expect([await r.get(k('px')), await r.exists(k('px')), await r.pttl(k('px'))]).toEqual([null, 0, -2])
  })
  it('INCR keeps the TTL, SET removes it, KEEPTTL keeps it', async () => {
    await r.set(k('ttl'), 1, 'PX', 60_000); await r.incr(k('ttl')); expect(await r.pttl(k('ttl'))).toBeGreaterThan(0)
    await r.set(k('ttl'), 5, 'KEEPTTL'); expect(await r.pttl(k('ttl'))).toBeGreaterThan(0)
    await r.set(k('ttl'), 5); expect(await r.pttl(k('ttl'))).toBe(-1)
  })
  it('EXPIRE NX does not extend a window', async () => { await r.set(k('ex'), 1); expect([await r.expire(k('ex'), 100, 'NX'), await r.expire(k('ex'), 900, 'NX')]).toEqual([1, 0]); expect(await r.ttl(k('ex'))).toBeLessThanOrEqual(100) })
  it('GETDEL hands a one-time value to one caller', async () => { await r.set(k('set'), 'v'); const got = await Promise.all(many.map((c) => c.getdel(k('set')))); expect(got.filter((v) => v === 'v')).toHaveLength(1) })
})

describe('Lua', () => {
  it('scripts are atomic: read, compute, write under contention', async () => {
    const s = `local v = tonumber(redis.call('GET', KEYS[1]) or '0') local x = 0 for i = 1, 500 do x = x + i end redis.call('SET', KEYS[1], v + 1) return v + 1`
    await Promise.all(Array.from({ length: 1_000 }, (_, i) => many[i % 20]!.eval(s, 1, k('lua'))))
    expect(await r.get(k('lua'))).toBe('1000') // Garnet needs LuaTransactionMode for this
  })
  it('EVALSHA works and an unknown script says NOSCRIPT', async () => {
    const sha = (await r.script('LOAD', 'return ARGV[1]')) as string
    expect(await r.evalsha(sha, 0, 'x')).toBe('x')
    await expect(r.evalsha('0'.repeat(40), 0)).rejects.toThrow(/NOSCRIPT/)
  })
  it('a failing script reports an error and the server keeps working', async () => {
    await expect(r.eval(`return redis.call('LPUSH', KEYS[1])`, 1, k('bad'))).rejects.toThrow()
    await expect(r.eval(`error('boom')`, 0)).rejects.toThrow(/boom/)
    expect(await r.ping()).toBe('PONG')
  })
})

describe('transactions', () => {
  it('MULTI applies all commands together', async () => {
    const res = await r.multi().set(k('tx'), 1).incrby(k('tx'), 4).pexpire(k('tx'), 60_000).get(k('tx')).exec()
    expect(res!.map(([e, v]) => [e, v])).toEqual([[null, 'OK'], [null, 5], [null, 1], [null, '5']])
  })
  it('DISCARD leaves nothing', async () => { const c = many[0]!; await c.multi({ pipeline: false }); await c.set(k('tx'), 'no'); await c.discard(); expect(await r.get(k('tx'))).toBe('5') })
  it('WATCH aborts when the key changed', async () => {
    const [a, b] = [many[0]!, many[1]!]
    await a.set(k('watch'), 1); await a.watch(k('watch')); await b.set(k('watch'), 2)
    expect(await a.multi().set(k('watch'), 3).exec()).toBeNull()
    expect(await r.get(k('watch'))).toBe('2')
  })
})

describe('patterns the shop will use', () => {
  it('rate-limit window: exact count, and the window ends', async () => {
    const run = (c: Redis) => c.eval(WINDOW_SCRIPT, 1, k('window'), 800) as Promise<[number, number]>
    const res = await Promise.all(Array.from({ length: 100 }, (_, i) => run(many[i % 20]!)))
    expect(res.map(([n]) => n).sort((a, b) => a - b)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1))
    expect(res.every(([, ttl]) => ttl > 0 && ttl <= 800)).toBe(true)
    await wait(950)
    expect((await run(r))[0]).toBe(1)
  })
  // Prototype of the Phase 2 OTP check: at most 5 tries, single use, no separate read and write.
  const VERIFY = `
    local h = redis.call('HGET', KEYS[1], 'hash')
    if not h then return 'EXPIRED' end
    if redis.call('HINCRBY', KEYS[1], 'tries', 1) > 5 then redis.call('DEL', KEYS[1]) return 'LOCKED' end
    if h ~= ARGV[1] then return 'WRONG' end
    redis.call('DEL', KEYS[1]) return 'OK'`
  const newOtp = async (key: string, ms: number) => { await r.multi().hset(key, 'hash', 'good', 'tries', 0).pexpire(key, ms).exec() }
  it('OTP: the right code works once, even in 50 parallel tries', async () => {
    await newOtp(k('otp'), 60_000)
    const res = await Promise.all(Array.from({ length: 50 }, (_, i) => many[i % 20]!.eval(VERIFY, 1, k('otp'), 'good')))
    expect(res.filter((x) => x === 'OK')).toHaveLength(1)
  })
  it('OTP: five wrong tries in parallel burn the code; counting keeps the TTL', async () => {
    await newOtp(k('otp'), 60_000)
    const res = await Promise.all(Array.from({ length: 5 }, (_, i) => many[i]!.eval(VERIFY, 1, k('otp'), 'bad')))
    expect(res).toEqual(Array(5).fill('WRONG'))
    expect(await r.pttl(k('otp'))).toBeGreaterThan(0)
    expect(await r.eval(VERIFY, 1, k('otp'), 'good')).toBe('LOCKED')
    expect(await r.eval(VERIFY, 1, k('otp'), 'good')).toBe('EXPIRED')
  })
  it('OTP: expires', async () => { await newOtp(k('otp2'), 250); await wait(400); expect(await r.eval(VERIFY, 1, k('otp2'), 'good')).toBe('EXPIRED') })
  it('a lock is released only by its owner', async () => {
    const release = `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0`
    await r.set(k('lock'), 'me', 'PX', 5_000, 'NX')
    expect([await r.eval(release, 1, k('lock'), 'other'), await r.eval(release, 1, k('lock'), 'me')]).toEqual([0, 1])
  })
  it('a due-time queue in a sorted set gives each item to one worker', async () => {
    await r.zadd(k('zq'), ...Array.from({ length: 200 }, (_, i) => [i, `job${i}`]).flat())
    const take = `local j = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1], 'LIMIT', 0, 1) if j[1] then redis.call('ZREM', KEYS[1], j[1]) return j[1] end return false`
    const got = (await Promise.all(Array.from({ length: 260 }, (_, i) => many[i % 20]!.eval(take, 1, k('zq'), 149)))).filter(Boolean)
    expect([got.length, new Set(got).size, await r.zcard(k('zq'))]).toEqual([150, 150, 50])
  })
  it('publish and subscribe', async () => {
    const s = redisClient(); await s.subscribe(k('ch'))
    const got = new Promise((res) => s.on('message', (_c, m) => res(m)))
    await r.publish(k('ch'), 'سلام'); expect(await got).toBe('سلام'); s.disconnect()
  })
})
