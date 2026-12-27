import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asApp, asMigrator, capture } from '../helpers/app.js'
import { ADMIN, age, challengeOf, Client, newPhone, SHOP, World } from '../helpers/auth.js'
import { CustomerAuth } from '../../src/auth/customer-auth.js'
import { CustomerSessions } from '../../src/auth/customer-sessions.js'
import { newToken } from '../../src/common/tokens.js'
import { runAuthCleanup } from '../../src/auth/cleanup.js'
import { SmsError, SmsService } from '../../src/sms/sms.js'
import { RedisService } from '../../src/infra/redis.service.js'

const log = capture()
let w: World
beforeAll(async () => { w = await World.start({}, { logStream: log.stream }) })
afterAll(() => w.app.close())
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0')
const events = (id: string) => asApp(async (c) => (await c.query('SELECT kind, severity, details FROM security_events WHERE subject_id=$1 ORDER BY id', [id])).rows as { kind: string; severity: string; details: Record<string, unknown> }[])
const count = (list: { status: number }[], s: number) => list.filter((r) => r.status === s).length
/** Lets a number ask again without waiting a minute. */
const forgetGap = async (what = 'gap') => { const r = w.app.get(RedisService).client; const p = r.options.keyPrefix!; const keys = await r.keys(`${p}otp:${what}:*`); if (keys.length) await r.del(...keys.map((k) => k.slice(p.length))) }

describe('sign-in with a code', () => {
  it('works from start to end, with a safe cookie', async () => {
    const phone = newPhone(), c = w.shop()
    const asked = await c.post('/auth/otp/request', { phone })
    expect([asked.status, asked.body]).toEqual([202, { challenge: expect.stringMatching(/^[\w-]{43}$/), resendAfterSeconds: 60, expiresInSeconds: 120 }])
    expect(asked.text).not.toContain(w.codeFor(phone))
    const r = await c.post('/auth/otp/verify', { phone, code: w.codeFor(phone) })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ authenticated: true, customer: { phone: `+98${phone.slice(1)}` } })
    const cookie = String(r.headers['set-cookie'])
    expect(cookie).toMatch(/^__Host-fsid=[\w-]{43};/)
    for (const f of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']) expect(cookie).toContain(f)
    expect(cookie).not.toContain('Domain')
    expect(r.text).not.toContain(c.cookie.split('=')[1])
    expect((await c.get('/me')).body.id).toBe(r.body.customer.id)
    expect((await c.get('/auth/session')).body.csrfToken).toBe(r.body.csrfToken)
  })
  it('accepts the code in Persian digits', async () => {
    const phone = newPhone(), c = w.shop()
    await c.post('/auth/otp/request', { phone })
    expect((await c.post('/auth/otp/verify', { phone: phone.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!), code: w.codeFor(phone).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]!) })).status).toBe(200)
  })
  it('the second sign-in is the same customer', async () => { const a = await w.customer(); await forgetGap(); expect((await w.customer(a.phone)).id).toBe(a.id) })
  it('stores only the hash of the token', async () => {
    const { client, id } = await w.customer()
    const rows = await asApp(async (c) => JSON.stringify((await c.query('SELECT *, encode(token_hash,\'hex\') h FROM customer_sessions WHERE customer_id=$1', [id])).rows))
    expect(rows).not.toContain(client.cookie.split('=')[1])
  })
  it.each(['', '123', '02112345678', '+449123456789', "09123456789' OR 1=1 --", '<script>'])('refuses the number %j', async (phone) => expect((await w.shop().post('/auth/otp/request', { phone })).status).toBe(422))
  it.each([{ phone: '09120000000', code: '12345' }, { phone: '09120000000', code: 123456 }, { phone: '09120000000', code: { $ne: '' } }, { phone: '09120000000', code: '123456', customerId: 'x' }, { phone: ['09120000000'], code: '123456' }])('refuses the body %j', async (body) => expect((await w.shop().post('/auth/otp/verify', body)).status).toBe(422))
})

describe('abuse of codes', () => {
  it('wrong, unknown, used and expired codes get the same answer', async () => {
    const phone = newPhone(), c = w.shop(), answers: string[] = []
    const tryIt = async (p: string, code: string) => { const r = await c.post('/auth/otp/verify', { phone: p, code }); const { requestId: _r, ...rest } = r.body; answers.push(JSON.stringify([r.status, rest])) }
    await tryIt(newPhone(), '000000')
    await c.post('/auth/otp/request', { phone })
    await tryIt(phone, wrong(w.codeFor(phone)))
    expect((await c.post('/auth/otp/verify', { phone, code: w.codeFor(phone) })).status).toBe(200)
    await tryIt(phone, w.codeFor(phone)) // replay
    const late = newPhone(); await c.post('/auth/otp/request', { phone: late })
    const r = w.app.get(RedisService).client, pre = r.options.keyPrefix!
    const codes = await r.keys(`${pre}otp:code:*`); expect(codes.length).toBeGreaterThan(0)
    for (const k of codes) { const ttl = await r.pttl(k.slice(pre.length)); expect(ttl).toBeGreaterThan(0); expect(ttl).toBeLessThanOrEqual(120_000); await r.pexpire(k.slice(pre.length), 1) }
    await new Promise((x) => setTimeout(x, 30))
    await tryIt(late, w.codeFor(late))
    expect(new Set(answers).size).toBe(1)
    expect(answers[0]).toContain('OTP_INVALID')
  })
  it('five wrong attempts end the code, even at the same moment', async () => {
    const phone = newPhone(); await w.shop().post('/auth/otp/request', { phone }); const code = w.codeFor(phone)
    const r = await Promise.all(Array.from({ length: 12 }, () => w.shop().post('/auth/otp/verify', { phone, code: wrong(code) })))
    expect(count(r, 401)).toBe(12)
    expect((await w.shop().post('/auth/otp/verify', { phone, code })).status).toBe(401)
  })
  it('four wrong attempts still leave one', async () => {
    const phone = newPhone(); await w.shop().post('/auth/otp/request', { phone }); const code = w.codeFor(phone)
    for (let i = 0; i < 4; i++) await w.shop().post('/auth/otp/verify', { phone, code: wrong(code) })
    expect((await w.shop().post('/auth/otp/verify', { phone, code })).status).toBe(200)
  })
  it('the right code sent 15 times at once opens one session', async () => {
    const phone = newPhone(); await w.shop().post('/auth/otp/request', { phone }); const code = w.codeFor(phone)
    const r = await Promise.all(Array.from({ length: 15 }, () => w.shop().post('/auth/otp/verify', { phone, code })))
    expect([count(r, 200), count(r, 401)]).toEqual([1, 14])
  })
  it('a code belongs to one number', async () => {
    const [a, b] = [newPhone(), newPhone()]
    await w.shop().post('/auth/otp/request', { phone: a }); await w.shop().post('/auth/otp/request', { phone: b })
    if (w.codeFor(a) !== w.codeFor(b)) expect((await w.shop().post('/auth/otp/verify', { phone: b, code: w.codeFor(a) })).status).toBe(401)
  })
  it('a stranger who types wrong codes or asks for new ones does not disturb the owner', async () => {
    const phone = newPhone(), owner = w.shop(), thief = w.shop()
    await owner.post('/auth/otp/request', { phone }); const code = w.codeFor(phone), challenge = challengeOf(phone)
    for (let i = 0; i < 6; i++) await thief.post('/auth/otp/verify', { phone, code, challenge: newToken() })
    await forgetGap(); await thief.post('/auth/otp/request', { phone })
    for (let i = 0; i < 6; i++) await thief.post('/auth/otp/verify', { phone, code: wrong(w.codeFor(phone)) })
    expect((await owner.post('/auth/otp/verify', { phone, code, challenge })).status).toBe(200)
  })
  it('ten per day for one number, three more for addresses that have not asked yet; a browser that signed in before has its own count', async () => {
    const { phone, client } = await w.customer(), s: number[] = []
    const asked = w.shop(); for (let i = 0; i < 13; i++) { await forgetGap('gap'); await forgetGap('hour'); s.push((await (i ? w.shop() : asked).post('/auth/otp/request', { phone })).status) }
    expect(s).toEqual([...Array(12).fill(202), 429]) // the sign-in above was the first
    await forgetGap('gap'); await forgetGap('hour'); expect((await asked.post('/auth/otp/request', { phone })).status).toBe(429)
    expect((await client.post('/auth/otp/request', { phone })).status).toBe(202)
    const other = w.shop(); other.extras = client.extras // the mark is worth nothing for another number
    const next = newPhone(); for (let i = 0; i < 8; i++) { await w.shop().post('/auth/otp/request', { phone: next }); await forgetGap() }
    expect((await other.post('/auth/otp/request', { phone: next })).status).toBe(429)
  })
  it('when strangers have used up their part, browsers that signed in before still get a code', async () => {
    const small = await World.start({ SMS_DAILY_LIMIT: '10' })
    try {
      const a = await small.customer(), r = []
      for (let i = 0; i < 9; i++) r.push(await small.shop().post('/auth/otp/request', { phone: newPhone() }))
      expect([count(r, 202), count(r, 503)]).toEqual([7, 2])
      expect((await a.client.post('/auth/otp/request', { phone: a.phone })).status).toBe(202)
    } finally { await small.app.close() }
  })
  it('an IPv6 network has a limit of its own, which does not touch a known browser on it', async () => {
    const big = await World.start({ SMS_DAILY_LIMIT: '100000' })
    try {
      const at = (net: number) => new Client(big.url, 'shop', `2001:db8:77:${net}::1`), a = await big.customer(newPhone(), at(9)), s: number[] = []
      for (let net = 1; net <= 4; net++) for (let i = 0; i < 6; i++) s.push(...(await Promise.all(Array.from({ length: 10 }, () => at(net).post('/auth/otp/request', { phone: newPhone() })))).map((r) => (r.status === 202 ? 202 : Number(r.headers['retry-after']))))
      expect([s.filter((x) => x === 202).length, s.filter((x) => x !== 202)]).toEqual([240, []]) // the sign-in above was confirmed and does not count
      expect((await at(5).post('/auth/otp/request', { phone: newPhone() })).status).toBe(429)
      expect((await a.client.post('/auth/otp/request', { phone: a.phone })).status).toBe(202)
    } finally { await big.app.close() }
  })
  it('a new code replaces the old one', async () => {
    const phone = newPhone(); await w.shop().post('/auth/otp/request', { phone }); const first = w.codeFor(phone)
    await forgetGap(); await w.shop().post('/auth/otp/request', { phone })
    if (first !== w.codeFor(phone)) expect((await w.shop().post('/auth/otp/verify', { phone, code: first })).status).toBe(401)
    expect((await w.shop().post('/auth/otp/verify', { phone, code: w.codeFor(phone) })).status).toBe(200)
  })
  it('ten requests at once send one message; the others are told how long to wait', async () => {
    const phone = newPhone(), r = await Promise.all(Array.from({ length: 10 }, () => w.shop().post('/auth/otp/request', { phone })))
    expect([count(r, 202), count(r, 429)]).toEqual([1, 9])
    expect(w.inbox.filter((m) => m.phone === `+98${phone.slice(1)}`)).toHaveLength(1)
    const wait = Number(r.find((x) => x.status === 429)!.headers['retry-after'])
    expect(wait).toBeGreaterThan(50); expect(wait).toBeLessThanOrEqual(60)
  })
  it('five per hour for one number, three more for addresses that have not asked yet', async () => {
    const phone = newPhone(), asked = w.shop(), s: number[] = [], ask = async (c: Client) => { s.push((await c.post('/auth/otp/request', { phone })).status); await forgetGap() }
    await ask(asked); for (let i = 0; i < 4; i++) await ask(w.shop())
    await ask(asked); for (let i = 0; i < 4; i++) await ask(w.shop())
    expect(s).toEqual([202, 202, 202, 202, 202, 429, 202, 202, 202, 429])
  })
  it('sixty per hour for one address, over many numbers', async () => {
    const big = await World.start({ SMS_DAILY_LIMIT: '10000' }) // calm: under attack an address gets less, see sms-abuse.test.ts
    try {
      const c = big.shop(), r = []; for (let i = 0; i < 7; i++) r.push(...await Promise.all(Array.from({ length: 10 }, () => c.post('/auth/otp/request', { phone: newPhone() }))))
      expect([count(r, 202), count(r, 429)]).toEqual([60, 10])
    } finally { await big.app.close() }
  })
  it('the daily limit of the shop stops all messages and is reported once', async () => {
    const small = await World.start({ SMS_DAILY_LIMIT: '3' })
    try {
      const events = async () => (await asApp((c) => c.query(`SELECT 1 FROM security_events WHERE kind='sms_daily_limit' AND details->>'limit'='3'`))).rowCount! // the limit marks this shop; others report here too
      const before = await events()
      const r = await Promise.all(Array.from({ length: 8 }, () => small.shop().post('/auth/otp/request', { phone: newPhone() })))
      expect([count(r, 202), count(r, 503)]).toEqual([3, 5])
      expect(small.inbox).toHaveLength(3)
      expect(await events() - before).toBe(1)
    } finally { await small.app.close() }
  })
})

describe('message service trouble', () => {
  const withSms = async (kind: 'PERMANENT' | 'UNKNOWN', fn: () => Promise<void>) => {
    const sms = w.app.get(SmsService) as unknown as { provider: { sendOtp: unknown } }, old = sms.provider.sendOtp
    sms.provider.sendOtp = async (phone: string, code: string) => { w.inbox.push({ phone, code }); throw new SmsError(kind, 'TEST') }
    try { await fn() } finally { sms.provider.sendOtp = old }
  }
  it('certainly not sent: the customer is told, the code is void, a new try is possible at once', async () => {
    const phone = newPhone()
    await withSms('PERMANENT', async () => { const r = await w.shop().post('/auth/otp/request', { phone }); expect([r.status, r.body.code]).toEqual([503, 'SMS_UNAVAILABLE']) })
    expect((await w.shop().post('/auth/otp/verify', { phone, code: w.codeFor(phone) })).status).toBe(401)
    expect((await w.shop().post('/auth/otp/request', { phone })).status).toBe(202)
  })
  it('no clear answer: the code stays valid, because the message may arrive', async () => {
    const phone = newPhone()
    await withSms('UNKNOWN', async () => expect((await w.shop().post('/auth/otp/request', { phone })).status).toBe(202))
    expect((await w.shop().post('/auth/otp/verify', { phone, code: w.codeFor(phone) })).status).toBe(200)
  })
  it('without a provider, sign-in says that it is not available', async () => {
    const none = await World.start({ SMS_PROVIDER: 'none' })
    try { expect((await none.shop().post('/auth/otp/request', { phone: newPhone() })).body.code).toBe('SMS_UNAVAILABLE') } finally { await none.app.close() }
  })
})

describe('sessions', () => {
  it('two devices are independent, and one can end the other', async () => {
    const a = await w.customer(); await forgetGap(); const b = await w.customer(a.phone)
    const list = (await a.client.get('/me/sessions')).body as { id: string; current: boolean; ip: string }[]
    expect(list).toHaveLength(2); expect(list.filter((s) => s.current)).toHaveLength(1)
    expect(JSON.stringify(list)).not.toContain(a.client.ip)
    expect((await a.client.del(`/me/sessions/${list.find((s) => !s.current)!.id}`)).status).toBe(204)
    expect((await b.client.copy().get('/me')).status).toBe(401)
    expect((await a.client.get('/me')).status).toBe(200)
  })
  it('sign out ends this device only; sign out everywhere ends all', async () => {
    const a = await w.customer(); await forgetGap(); const b = await w.customer(a.phone); await forgetGap(); const c = await w.customer(a.phone)
    const old = a.client.copy()
    const out = await a.client.post('/auth/logout'); expect(out.status).toBe(204); expect(String(out.headers['set-cookie'])).toMatch(/__Host-fsid=;.*Expires=Thu, 01 Jan 1970/)
    expect((await old.get('/me')).status).toBe(401)
    expect((await b.client.get('/me')).status).toBe(200)
    const [ob, oc] = [b.client.copy(), c.client.copy()]
    expect((await b.client.post('/auth/logout-all')).status).toBe(204)
    expect([(await ob.get('/me')).status, (await oc.get('/me')).status]).toEqual([401, 401])
    expect((await events(a.id)).map((e) => e.kind)).toEqual(['customer_login', 'customer_login', 'customer_login', 'customer_logout', 'customer_sessions_ended'])
  })
  it('signing in again in the same browser gives a new token and ends the old one (fixation)', async () => {
    const a = await w.customer(), old = a.client.copy(); await forgetGap()
    await w.customer(a.phone, a.client)
    expect(a.client.cookie).not.toBe(old.cookie)
    expect((await old.get('/me')).status).toBe(401)
    const thief = await w.customer(), planted = w.shop(); planted.cookie = thief.client.cookie
    const victim = await w.customer(newPhone(), planted); expect(victim.client.cookie).not.toBe(thief.client.cookie)
    expect((await thief.client.get('/me')).status).toBe(401) // the planted session is dead, for the one who planted it too
  })
  it.each([['expires_at', '1 second'], ['last_seen_at', '14 days 1 minute']])('ends by time: %s', async (col, by) => { const a = await w.customer(); await age('customer_sessions', col, a.id, by); const r = await a.client.get('/me'); expect(r.status).toBe(401); expect(String(r.headers['set-cookie'])).toContain('__Host-fsid=;') })
  it('activity is recorded, but not more than once a minute', async () => {
    const a = await w.customer(), seen = () => asApp(async (c) => (await c.query('SELECT last_seen_at t FROM customer_sessions WHERE customer_id=$1', [a.id])).rows[0].t.getTime() as number)
    const t0 = await seen(); await a.client.get('/me'); expect(await seen()).toBe(t0)
    await age('customer_sessions', 'last_seen_at', a.id, '2 minutes'); await a.client.get('/me'); expect(Date.now() - (await seen())).toBeLessThan(5_000)
  })
  it('at most ten; the least recently used one ends', async () => {
    const a = await w.customer()
    await asMigrator((c) => c.query(`INSERT INTO customer_sessions(customer_id, token_hash, expires_at, last_seen_at) SELECT $1, sha256(gen_random_uuid()::text::bytea), now() + interval '1 day', now() - n * interval '1 hour' FROM generate_series(1, 9) n`, [a.id]))
    await forgetGap(); await w.customer(a.phone)
    const { rows } = await asApp((c) => c.query(`SELECT count(*) FILTER (WHERE revoked_at IS NULL)::int AS live, max(revoked_reason) AS why, extract(hour FROM now() - min(last_seen_at) FILTER (WHERE revoked_at IS NOT NULL))::int AS age FROM customer_sessions WHERE customer_id=$1`, [a.id]))
    expect(rows[0]).toEqual({ live: 10, why: 'LIMIT', age: 9 })
  })
  it.each(['', 'x', 'A'.repeat(43), 'A'.repeat(42), `${'A'.repeat(43)}'--`, '../../etc'])('a forged token %j is nobody', async (t) => { const c = w.shop(); c.cookie = `__Host-fsid=${t}`; expect((await c.get('/me')).status).toBe(401) })
  it('/auth/session tells a visitor that nobody is signed in', async () => expect((await w.shop().get('/auth/session')).body).toEqual({ authenticated: false, customer: null, csrfToken: null }))
  it('a session survives a restart of the API', async () => {
    const a = await w.customer(), other = await World.start()
    try { const c = other.shop(); c.cookie = a.client.cookie; expect((await c.get('/me')).status).toBe(200) } finally { await other.app.close() }
  })
  it('fifteen sign-ins at the same moment keep the limit of ten', async () => {
    const a = await w.customer(), auth = w.app.get(CustomerAuth) as unknown as { otp: object; signIn: CustomerAuth['signIn'] }, otp = auth.otp
    auth.otp = { consume: async () => true } // only the code check is skipped; the rest is the real sign-in
    try { for (let i = 0; i < 3; i++) await Promise.all(Array.from({ length: 5 }, () => auth.signIn(`+98${a.phone.slice(1)}`, '', '', { requestId: 't', ip: null, userAgent: null }, undefined))) } finally { auth.otp = otp }
    expect((await asApp((c) => c.query('SELECT 1 FROM customer_sessions WHERE customer_id=$1 AND revoked_at IS NULL', [a.id]))).rowCount).toBe(10)
  })
  it('sign out everywhere also ends a sign-in that is just being saved', async () => {
    const a = await w.customer(), info = { requestId: 't', ip: null, userAgent: null }, s = w.app.get(CustomerSessions)
    let ending: Promise<unknown> = Promise.resolve()
    await w.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM customers WHERE id=${a.id}::uuid FOR NO KEY UPDATE`
      await s.create(tx, a.id, info, undefined)
      ending = w.db.$transaction((t) => s.endAll(t, a.id, 'LOGOUT_ALL', info))
      await new Promise((r) => setTimeout(r, 300))
    })
    await ending
    expect((await asApp((c) => c.query('SELECT 1 FROM customer_sessions WHERE customer_id=$1 AND revoked_at IS NULL', [a.id]))).rowCount).toBe(0)
  })
})

describe('ownership', () => {
  it('another customer\'s session looks as if it did not exist', async () => {
    const [a, b] = [await w.customer(), await w.customer()]
    const id = ((await b.client.get('/me/sessions')).body as { id: string }[])[0]!.id
    const theirs = await a.client.del(`/me/sessions/${id}`), none = await a.client.del('/me/sessions/3f0c2a52-6b1e-4d1c-9a51-0f5b7a3f8f11')
    expect([theirs.status, none.status, theirs.body.code]).toEqual([404, 404, none.body.code])
    expect((await b.client.get('/me')).status).toBe(200)
    expect((await a.client.del('/me/sessions/not-a-uuid')).status).toBe(400)
  })
})

describe('CSRF and origin', () => {
  it.each([['no token', { 'X-CSRF-Token': '' }, 'CSRF_REFUSED'], ['a wrong token', { 'X-CSRF-Token': 'x'.repeat(43) }, 'CSRF_REFUSED'], ['another site', { Origin: 'https://evil.test' }, 'ORIGIN_REFUSED'], ['a look-alike', { Origin: `${SHOP}.evil.test` }, 'ORIGIN_REFUSED'], ['null', { Origin: 'null' }, 'ORIGIN_REFUSED'], ['the admin panel', { Origin: ADMIN }, 'ORIGIN_REFUSED']])('%s is refused and changes nothing', async (_n, h, code) => {
    const a = await w.customer(), r = await a.client.copy().post('/auth/logout-all', {}, h as Record<string, string>)
    expect([r.status, r.body.code]).toEqual([403, code])
    expect((await a.client.get('/me')).status).toBe(200)
  })
  it('a token of another session is refused', async () => { const [a, b] = [await w.customer(), await w.customer()]; expect((await a.client.post('/auth/logout', {}, { 'X-CSRF-Token': b.client.csrf })).status).toBe(403) })
  it('even sign-in needs the right origin', async () => expect((await w.shop().post('/auth/otp/request', { phone: newPhone() }, { Origin: 'https://evil.test' })).status).toBe(403))
})

describe('when a service is down', () => {
  it('without Redis no code is sent and none is accepted', async () => {
    const dead = new URL(process.env.REDIS_URL!); dead.port = '1'
    const x = await World.start({ REDIS_URL: dead.toString() })
    try {
      expect((await x.shop().post('/auth/otp/request', { phone: newPhone() })).status).toBe(503)
      expect((await x.shop().post('/auth/otp/verify', { phone: newPhone(), code: '000000' })).status).toBe(503)
      expect(x.inbox).toHaveLength(0)
      const a = await w.customer(), c = x.shop(); c.cookie = a.client.cookie
      expect((await c.get('/me')).status).toBe(200) // sessions live in PostgreSQL
    } finally { await x.app.close() }
  })
  it('without PostgreSQL a valid cookie is not trusted', async () => {
    const a = await w.customer(), dead = new URL(process.env.DATABASE_URL!); dead.port = '1'
    const x = await World.start({ DATABASE_URL: dead.toString() })
    try { const c = x.shop(); c.cookie = a.client.cookie; const r = await c.get('/me'); expect([r.status, r.body.code]).toEqual([503, 'UNAVAILABLE']) } finally { await x.app.close() }
  })
})

describe('interruptions', () => {
  it('a restart between asking and typing the code loses nothing', async () => {
    const pre = { REDIS_KEY_PREFIX: `fes:test:r${Date.now()}:` }, phone = newPhone()
    const first = await World.start(pre); await first.shop().post('/auth/otp/request', { phone }); const code = first.codeFor(phone); await first.app.close()
    const second = await World.start(pre)
    try { expect((await second.shop().post('/auth/otp/verify', { phone, code })).status).toBe(200) } finally { await second.app.close() }
  })
  it('the database fails after the code was used: no session, and the code is not given back', async () => {
    const pre = { REDIS_KEY_PREFIX: `fes:test:d${Date.now()}:` }, phone = newPhone(), dead = new URL(process.env.DATABASE_URL!); dead.port = '1'
    const x = await World.start({ ...pre, DATABASE_URL: dead.toString() }), y = await World.start(pre)
    try {
      await x.shop().post('/auth/otp/request', { phone }); const body = { phone, code: x.codeFor(phone) }
      const r = await x.shop().post('/auth/otp/verify', body); expect([r.status, r.headers['set-cookie']]).toEqual([503, undefined])
      expect((await y.shop().post('/auth/otp/verify', body)).status).toBe(401)
    } finally { await x.app.close(); await y.app.close() }
  })
  it('the browser disappears during sign-in: the server goes on, and the code is used up', async () => {
    const phone = newPhone(); await w.shop().post('/auth/otp/request', { phone }); const code = w.codeFor(phone)
    await fetch(`${w.url}/api/v1/auth/otp/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: SHOP }, body: JSON.stringify({ phone, code, challenge: challengeOf(phone) }), signal: AbortSignal.timeout(4) }).catch(() => undefined)
    await new Promise((r) => setTimeout(r, 300))
    expect([200, 401]).toContain((await w.shop().post('/auth/otp/verify', { phone, code })).status)
    expect((await asApp((c) => c.query(`SELECT 1 FROM customer_sessions s JOIN customers k ON k.id=s.customer_id WHERE k.phone=$1`, [`+98${phone.slice(1)}`]))).rowCount).toBe(1)
  })
})

it('cleanup deletes only sessions that ended more than 90 days ago, in batches', async () => {
  const a = await w.customer()
  await asMigrator((c) => c.query(`INSERT INTO customer_sessions(customer_id, token_hash, created_at, expires_at) SELECT $1, sha256(gen_random_uuid()::text::bytea), now() - interval '200 days', now() - d * interval '1 day' FROM unnest(ARRAY[91,95,100,120,150,89,10]) d`, [a.id]))
  const signal = new AbortController().signal
  expect(await runAuthCleanup(w.db, { signal }, 2)).toBeGreaterThanOrEqual(5)
  expect(await runAuthCleanup(w.db, { signal }, 2)).toBe(0)
  expect((await asApp((c) => c.query('SELECT 1 FROM customer_sessions WHERE customer_id=$1', [a.id]))).rowCount).toBe(3)
})

it('no code, token or number reaches the logs, the events or Redis', async () => {
  const { phone, client, id } = await w.customer(); await client.get('/me')
  const code = w.codeFor(phone), token = client.cookie.split('=')[1]!
  await new Promise((r) => setTimeout(r, 100))
  const r = w.app.get(RedisService).client, keys = (await r.keys(`${r.options.keyPrefix}*`)).join('\n')
  const db = JSON.stringify(await events(id))
  for (const text of [log.text(), keys, db]) for (const s of [phone, phone.slice(1), token, client.csrf]) expect(text).not.toContain(s)
  expect(log.text()).toContain('sms accepted')
  for (const m of w.inbox.slice(-200)) expect(log.text()).not.toMatch(new RegExp(`(?<![\\w.-])${m.code}(?![\\w.-])`))
  expect(code).toMatch(/^\d{6}$/)
})
