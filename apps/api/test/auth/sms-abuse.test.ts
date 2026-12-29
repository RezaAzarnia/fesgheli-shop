// Attacks on the SMS budget (D-24): from many addresses, at the same moment, by programs that solve puzzles and by those that do not.
// The question is always the same two: how much can they spend, and can real customers still sign in.
import { afterEach, describe, expect, it } from 'vitest'
import { asApp, capture } from '../helpers/app.js'
import { Client, newPhone, solve, World } from '../helpers/auth.js'
import { newPuzzle, zeroBits } from '../../src/auth/proof.js'
import { mac } from '../../src/common/tokens.js'
import { budget } from '../../src/auth/otp.service.js'
import { normalisePhone } from '../../src/auth/phone.js'
import { ENV, type Env } from '../../src/config/env.js'
import { RedisService } from '../../src/infra/redis.service.js'
import { SmsError, SmsService } from '../../src/sms/sms.js'

const worlds: World[] = []
afterEach(async () => { await Promise.all(worlds.splice(0).map((w) => w.app.close())) })
const world = async (limit: number, over: Record<string, string> = {}, options = {}) => { const w = await World.start({ SMS_DAILY_LIMIT: String(limit), ...over }, options); worlds.push(w); return w }
const count = (list: { status: number }[], s: number) => list.filter((r) => r.status === s).length
const redis = (w: World) => w.app.get(RedisService).client
const ask = (c: Client, phone = newPhone()) => c.post('/auth/otp/request', { phone })
/** Lets every number ask again without waiting a minute. */
/** By its exact name: a search looks at the keys of all earlier runs too, 150 ms for a day's work, and this is called fifty times. */
const forgetGap = (w: World, phone: string) => redis(w).del(`otp:gap:${mac(w.app.get<Env>(ENV).AUTH_SECRET, 'otp-phone', normalisePhone(phone)!)}`)
/** Every request from a new address with a new number: limits per address and per number see nothing. */
async function attack(w: World, n: number, solves: boolean) {
  const r = []
  for (let i = 0; i < n; i += 25) r.push(...await Promise.all(Array.from({ length: Math.min(25, n - i) }, () => { const c = w.shop(); c.solves = solves; return ask(c) })))
  return r
}
const events = async (kind: string) => (await asApp((c) => c.query('SELECT details FROM security_events WHERE kind=$1', [kind]))).rowCount!

describe('budget', () => {
  it('leaves a fifth to known browsers and spreads the rest over the day', () => expect(budget(2_000)).toEqual({ day: 1_600, hour: 200, steps: [20, 50, 100] }))
  it.each([1, 3, 10, 100, 101, 2_000, 1_000_000])('has steps in rising order for %d messages', (n) => { const b = budget(n); expect(b.steps).toEqual([...b.steps].sort((x, y) => x - y)); expect(b.day).toBeLessThanOrEqual(n); expect(b.steps[0]).toBeGreaterThanOrEqual(20) })
})

describe('attack from many addresses', () => {
  it('programs that solve nothing get the first step, and customers still sign in', async () => {
    const w = await world(1_000), b = budget(1_000), known = await w.customer(), before = await events('sms_abuse_suspected')
    const r = await attack(w, 150, false)
    expect([count(r, 202), count(r, 428)]).toEqual([b.steps[0], 150 - b.steps[0]!])
    expect(await events('sms_abuse_suspected') - before).toBeGreaterThanOrEqual(1)
    const fresh = await w.customer()
    expect(fresh.client.solved).toBe(1)
    known.client.solves = false
    expect((await ask(known.client, known.phone)).status).toBe(202) // no puzzle for a browser that signed in before
  })
  it('programs that solve every puzzle stop at the hourly limit, exactly, also when all come at once; the next hour works again', async () => {
    const w = await world(400), b = budget(400), known = await w.customer()
    const r = await Promise.all(Array.from({ length: 160 }, () => ask(w.shop())))
    expect(count(r, 202)).toBe(b.hour)
    expect(count(r, 503)).toBe(160 - b.hour)
    expect(w.inbox).toHaveLength(b.hour + 1)
    const full = r.find((x) => x.status === 503)!
    expect([full.body.code, Number(full.headers['retry-after']) > 3_500]).toEqual(['SMS_UNAVAILABLE', true])
    expect((await ask(known.client, known.phone)).status).toBe(202)
    // The hour ends: new customers are back without anyone doing anything.
    await redis(w).pexpire('otp:open', 1); await new Promise((x) => setTimeout(x, 30))
    await w.customer()
    expect(Number(await redis(w).get('otp:shop'))).toBe(b.hour + 3)
  })
  it('the harder the attack, the harder the puzzle', async () => {
    const w = await world(1_600), b = budget(1_600), seen: number[] = [] // hour 160, steps 20, 40, 80
    for (const at of [0, ...b.steps]) {
      await redis(w).set('otp:open', at, 'PX', 60_000)
      const c = w.shop(); c.solves = false; const r = await ask(c); seen.push(r.status === 202 ? 0 : r.body.bits as number)
    }
    expect(seen).toEqual([0, 4, 6, 8])
  })
  it('real sign-ins never look like an attack, however many there are', async () => {
    const w = await world(100_000) // steps far away; the counter itself is the point
    for (let i = 0; i < 6; i++) await Promise.all(Array.from({ length: 10 }, () => w.customer()))
    expect([await redis(w).get('otp:open'), await redis(w).get('otp:shop')]).toEqual(['0', '60'])
  })
  it('many customers behind one address of a mobile operator: only unconfirmed requests count', async () => {
    const w = await world(100_000), ip = '10.9.8.7'
    for (let i = 0; i < 20; i++) await w.customer(newPhone(), new Client(w.url, 'shop', ip))
    expect([await redis(w).get(`otp:ip:${ip}`), await redis(w).get(`otp:net:${ip}`)]).toEqual(['0', '0']) // without this the sixth would already need a puzzle
    const c = new Client(w.url, 'shop', ip); c.solves = false
    expect((await ask(c)).status).toBe(202)
  })
  it('one address with many unconfirmed requests gets puzzles; others do not', async () => {
    const w = await world(100_000), c = w.shop(); c.solves = false; const s = []
    for (let i = 0; i < 7; i++) s.push((await ask(c)).status)
    expect(s).toEqual([202, 202, 202, 202, 202, 428, 428])
    const other = w.shop(); other.solves = false; expect((await ask(other)).status).toBe(202)
  })
  it('one address cannot use up the codes of a number and keep its owner out', async () => {
    const w = await world(100_000), phone = newPhone(), thief = w.shop(), s = []
    for (let i = 0; i < 6; i++) { s.push((await ask(thief, phone)).status); await forgetGap(w, phone) }
    expect(s).toEqual([202, 202, 202, 202, 429, 429])
    expect((await w.customer(phone)).id).toBeTruthy()
  })
  it('three addresses cannot either: they need puzzles, and an address that has not asked yet still gets a code', async () => {
    const w = await world(100_000), phone = newPhone(), thieves = [w.shop(), w.shop(), w.shop()], used = () => asApp(async (c) => (await c.query(`SELECT 1 FROM security_events WHERE kind='otp_number_used_up' AND details->>'phoneRef'=$1`, [mac(w.app.get<Env>(ENV).AUTH_SECRET, 'otp-phone', normalisePhone(phone)!).slice(0, 12)])).rowCount!); let sent = 0
    for (let hour = 0; hour < 4; hour++) {
      for (const t of thieves) for (let i = 0; i < 4; i++) { if ((await ask(t, phone)).status === 202) sent++; await forgetGap(w, phone) }
      const keys = await redis(w).keys(`${redis(w).options.keyPrefix}otp:*hour:*`); if (keys.length) await redis(w).del(...keys.map((k) => k.slice(redis(w).options.keyPrefix!.length))) // the next hour
    }
    expect([sent, thieves.some((t) => t.solved > 0)]).toEqual([10, true])
    expect(await used()).toBe(1) // staff can see it, once; other test files report other numbers at the same time
    expect((await w.customer(phone)).id).toBeTruthy()
  })
  it('hour after hour: the day lasts for at least seven hours of a full attack, and staff knew in the first', async () => {
    const w = await world(200), b = budget(200), before = await events('sms_hourly_limit'); let hours = 0
    for (; hours < 24; hours++) {
      const r = await attack(w, 30, true), sent = count(r, 202)
      if (hours === 0) expect(await events('sms_hourly_limit') - before).toBe(1)
      if (sent < b.hour) break
      await redis(w).del('otp:open')
    }
    expect([hours, Number(await redis(w).get('otp:shop'))]).toEqual([8, b.day])
  })
  it('under full attack an address with many unconfirmed messages waits, one without gets through', async () => {
    const w = await world(1_600), busy = w.shop()
    for (let i = 0; i < 15; i++) expect((await ask(busy)).status).toBe(202)
    await redis(w).set('otp:open', budget(1_600).steps[2]!, 'PX', 60_000)
    expect((await ask(busy)).status).toBe(429)
    expect((await w.customer()).id).toBeTruthy()
  })
  it('one address alone cannot shut out the others, nor the customers who share an address with it', async () => {
    const w = await world(2_000), b = budget(2_000), ip = '10.6.6.6', bad = new Client(w.url, 'shop', ip), s = []
    for (let i = 0; i < 7; i++) s.push(...await Promise.all(Array.from({ length: 10 }, () => ask(bad))))
    expect(count(s, 202)).toBe(60); expect(b.steps[2]).toBeGreaterThan(60) // the step that refuses is out of its reach
    const operator = '10.7.7.7' // several people behind one address, waiting for their codes at the same time
    const people = Array.from({ length: 12 }, () => ({ phone: newPhone(), c: new Client(w.url, 'shop', operator) }))
    for (const p of people) expect((await ask(p.c, p.phone)).status).toBe(202)
    for (const p of people) expect((await p.c.post('/auth/otp/verify', { phone: p.phone, code: w.codeFor(p.phone) })).status).toBe(200)
  })
  it('a lost answer of Redis costs the customer nothing', async () => {
    const w = await world(1_000), c = w.shop(), phone = newPhone(), r = redis(w), real = r.eval.bind(r) as (...a: unknown[]) => Promise<unknown>; let lost = 0
    ;(r as { eval: unknown }).eval = async (...a: unknown[]) => { const x = await real(...a); if (a[1] === 11 && !lost++) throw new Error('Command timed out'); return x }
    expect((await ask(c, phone)).status).toBe(503)
    await new Promise((x) => setTimeout(x, 50))
    expect([await r.get('otp:shop'), await r.get('otp:open'), await r.get(`otp:ip:${c.ip}`)]).toEqual(['0', '0', '0'])
    expect((await ask(c, phone)).status).toBe(202)
  })
})

describe('puzzle', () => {
  const asked = async (w: World, phone = newPhone()) => { await redis(w).set('otp:open', budget(1_000).steps[0]!, 'PX', 60_000); const c = w.shop(); c.solves = false; const r = await ask(c, phone); expect(r.status).toBe(428); return { phone, c, puzzle: r.body.puzzle as string, bits: r.body.bits as number } }
  it('the answer says what to do and nothing about the customer', async () => {
    const w = await world(1_000), known = await w.customer(); await forgetGap(w, known.phone); const a = await asked(w, known.phone), b = await asked(w)
    const shape = async (phone: string) => { const c = w.shop(); c.solves = false; const { requestId: _r, puzzle: _p, ...rest } = (await ask(c, phone)).body; return rest }
    expect(await shape(a.phone)).toEqual(await shape(b.phone))
    expect(await shape(b.phone)).toEqual({ type: 'about:blank', status: 428, code: 'PUZZLE_REQUIRED', title: expect.any(String), bits: 4 })
  })
  it('is spent once, even by twenty requests at the same moment', async () => {
    const w = await world(1_000), a = await asked(w), body = { phone: a.phone, puzzle: a.puzzle, solution: solve(a.puzzle, a.bits) }
    const r = await Promise.all(Array.from({ length: 20 }, () => { const c = w.shop(); c.solves = false; return c.post('/auth/otp/request', body) }))
    expect(count(r, 202)).toBe(1)
    await forgetGap(w, a.phone)
    expect((await a.c.post('/auth/otp/request', body)).status).toBe(428)
  })
  it('does not count for another number, or when it is not solved', async () => {
    const w = await world(1_000), a = await asked(w), solution = solve(a.puzzle, a.bits), wrong = String([...Array(1_000).keys()].find((n) => zeroBits(a.puzzle, String(n)) < a.bits))
    expect((await a.c.post('/auth/otp/request', { phone: newPhone(), puzzle: a.puzzle, solution })).status).toBe(428)
    expect((await a.c.post('/auth/otp/request', { phone: a.phone, puzzle: a.puzzle, solution: wrong })).status).toBe(428)
  })
  it.each([{ puzzle: 'x'.repeat(161), solution: '1' }, { puzzle: 'x', solution: '-1' }, { puzzle: 'x', solution: 1 }, { puzzle: { a: 1 }, solution: '1' }])('refuses the form %j', async (p) => {
    const w = await world(1_000); expect((await w.shop().post('/auth/otp/request', { phone: newPhone(), ...p })).status).toBe(422)
  })
})

describe('an old, easier puzzle', () => {
  it('is accepted for a moment after the attack has grown, not for minutes', async () => {
    const w = await world(1_000), secret = w.app.get<Env>(ENV).AUTH_SECRET, b = budget(1_000); await redis(w).set('otp:open', b.steps[1]!, 'PX', 60_000) // now 6 bits
    const status = async (ageMs: number) => { const phone = newPhone(), c = w.shop(), puzzle = newPuzzle(secret, normalisePhone(phone)!, 4, Date.now() - ageMs); c.solves = false; return (await c.post('/auth/otp/request', { phone, puzzle, solution: solve(puzzle, 4) })).status }
    expect([await status(1_000), await status(60_000)]).toEqual([202, 428])
  })
})

describe('provider in trouble', () => {
  it('nothing is spent for messages that were not sent; sending pauses and comes back by itself; staff are told', async () => {
    const log = capture(), w = await world(1_000, {}, { logStream: log.stream }), sms = w.app.get(SmsService), before = await events('sms_provider_down')
    sms.timing = { ...sms.timing, retryDelayMs: 1, pauseMs: 300 }
    const provider = (sms as unknown as { provider: { sendOtp: unknown } }).provider, works = provider.sendOtp
    provider.sendOtp = async () => { throw new SmsError('TEMPORARY', 'TEST') }
    const first = []; for (let i = 0; i < 5; i++) first.push(await ask(w.shop()))
    expect(count(first, 503)).toBe(5)
    expect([await redis(w).get('otp:shop'), await redis(w).get('otp:open')]).toEqual(['0', '0'])
    const phone = newPhone(), paused = await ask(w.shop(), phone)
    expect([paused.status, paused.body.code, paused.headers['retry-after']]).toEqual([503, 'SMS_UNAVAILABLE', '1'])
    expect(await events('sms_provider_down') - before).toBe(1)
    await new Promise((r) => setTimeout(r, 50)); expect(log.text()).toMatch(/"kind":"sms_provider_down".*"security alert"/)
    provider.sendOtp = works; await new Promise((r) => setTimeout(r, 320))
    await w.customer(phone) // the refused request used up nothing of this number
  })
  it('messages that wait for the test of the provider use up nothing', async () => {
    const w = await world(100_000), sms = w.app.get(SmsService); sms.timing = { ...sms.timing, retryDelayMs: 1, pauseMs: 100 }
    const provider = (sms as unknown as { provider: { sendOtp: unknown } }).provider; let calls = 0
    provider.sendOtp = async () => { calls++; await new Promise((r) => setTimeout(r, 200)); throw new SmsError('UNKNOWN', 'TEST') }
    await Promise.all(Array.from({ length: 5 }, () => ask(w.shop()))); await new Promise((r) => setTimeout(r, 120)); sms.timing.pauseMs = 60_000
    const cs = Array.from({ length: 10 }, () => w.shop()), r = await Promise.all(cs.map((c) => ask(c)))
    expect([calls, count(r, 202), count(r, 503)]).toEqual([6, 1, 9])
    for (const [i, c] of cs.entries()) if (r[i]!.status === 503) expect(Number(await redis(w).get(`otp:ip:${c.ip}`))).toBe(0)
  })
  it('a message with an unknown result stays paid for', async () => {
    const w = await world(1_000), provider = (w.app.get(SmsService) as unknown as { provider: { sendOtp: unknown } }).provider
    provider.sendOtp = async () => { throw new SmsError('UNKNOWN', 'TEST') }
    expect((await ask(w.shop())).status).toBe(202)
    expect(await redis(w).get('otp:shop')).toBe('1')
  })
})
