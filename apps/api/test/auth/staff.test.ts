import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asApp, asMigrator, capture, testEnv } from '../helpers/app.js'
import { age, newIp, PASSWORD, type Person, World } from '../helpers/auth.js'
import { RedisService } from '../../src/infra/redis.service.js'
import { LoginThrottle } from '../../src/staff/login-throttle.js'
import { StaffAdmin } from '../../src/staff/staff-admin.js'

/** Invented, like every password in these tests. */
const NEXT = 'copper-meadow-whistle-81'
const log = capture()
let w: World, owner: Person
beforeAll(async () => { w = await World.start({}, { logStream: log.stream }); owner = await w.staff('owner') })
afterAll(() => w.app.close())
const count = (list: { status: number }[], s: number) => list.filter((r) => r.status === s).length
const audit = (entity: string) => asApp(async (c) => (await c.query('SELECT action, result, staff_id, actor_role, before, after, reason, ip, user_agent, request_id FROM audit_logs WHERE entity_id=$1 ORDER BY id', [entity])).rows)
const events = (id: string) => asApp(async (c) => (await c.query('SELECT kind, severity FROM security_events WHERE subject_id=$1 ORDER BY id', [id])).rows)
const version = async (id: string) => (await w.db.staffUser.findUniqueOrThrow({ where: { id } })).version
/** Other tests may have left the proof of identity old. */
const fresh = async (p: Person) => {
  await w.app.get(RedisService).client.del(`rl:mfa-code:${p.id}:confirm`) // the limit has its own test
  expect((await p.client.post('/admin/auth/reauth', p.recovery.length ? { code: await w.freshTotp(p.id) } : { password: PASSWORD })).status).toBe(200)
}
const ticketFor = async (p: Person, client = w.admin()) => ({ client, ticket: (await client.post('/admin/auth/login', { email: p.email, password: PASSWORD })).body.ticket as string })

describe('sign-in with e-mail and password', () => {
  it('gives a strict, short session at once, and the mark of a known browser', async () => {
    const p = await w.staff('support'), c = w.admin(), r = await c.post('/admin/auth/login', { email: p.email.toUpperCase(), password: PASSWORD })
    expect(r.status).toBe(200); expect(Object.keys(r.body)).toEqual(['csrfToken'])
    const cookie = String(r.headers['set-cookie'])
    for (const f of ['__Host-fadm=', '__Host-fka=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(cookie).toContain(f)
    expect((await c.get('/admin/me')).body).toMatchObject({ id: p.id, mfaEnabled: false })
    expect((await audit((await asApp((q) => q.query('SELECT id FROM staff_sessions WHERE staff_id=$1 ORDER BY created_at DESC LIMIT 1', [p.id]))).rows[0].id)).at(-1)).toMatchObject({ action: 'staff.login', staff_id: p.id, after: { factor: 'password' } })
  })
  it('a new sign-in in the same browser ends the session before it', async () => {
    const p = await w.staff('support'), old = p.client.copy(); await w.login(p, p.client)
    expect([(await old.get('/admin/me')).status, (await p.client.get('/admin/me')).status]).toEqual([401, 200])
  })
  it('a right password clears the count; four mistakes a day later do not lock anybody', async () => {
    const p = await w.staff('support'), c = w.admin(), s: number[] = []
    for (let round = 0; round < 2; round++) { for (let i = 0; i < 3; i++) s.push((await c.post('/admin/auth/login', { email: p.email, password: 'wrong-password-here' })).status); s.push((await c.post('/admin/auth/login', { email: p.email, password: PASSWORD })).status) }
    expect(s).toEqual([401, 401, 401, 200, 401, 401, 401, 200])
  })
  it.each([
    ['suspended', `status='SUSPENDED'`], ['given a new password', `password_changed_at=now()`], ['given a second factor', `totp_secret_enc='x', mfa_enrolled_at=now()`],
  ])('nothing opens if the account is %s while the password is being checked', async (_what, change) => {
    const p = await w.staff('support'), c = w.admin(); await p.client.post('/admin/auth/logout')
    // Holds the row as the other change does. The sign-in checks the password meanwhile and then has to wait for it.
    await asMigrator(async (q) => {
      await q.query('BEGIN'); await q.query(`UPDATE staff_users SET ${change} WHERE id=$1`, [p.id])
      const going = c.post('/admin/auth/login', { email: p.email, password: PASSWORD })
      for (let i = 0; ; i++) { if ((await q.query('SELECT 1 FROM pg_locks WHERE NOT granted AND transactionid = pg_current_xact_id()::xid')).rowCount) break; if (i > 200) throw new Error('the sign-in never waited'); await new Promise((d) => setTimeout(d, 20)) }
      await q.query('COMMIT')
      const r = await going; expect([r.status, r.body.code]).toEqual([401, 'LOGIN_EXPIRED'])
    })
    expect((await asApp((q) => q.query('SELECT 1 FROM staff_sessions WHERE staff_id=$1 AND revoked_at IS NULL', [p.id]))).rowCount).toBe(0)
  })
  it('an account from the time of the obligatory phone signs in with its password', async () => {
    const p = await w.staff('support', { phone: true }), sql = readFileSync('prisma/migrations/20261230120000_optional_second_factor/migration.sql', 'utf8')
    const update = /^UPDATE staff_users .*;$/m.exec(sql)![0].replace(';', ` AND id='${p.id}'`), old = await w.freshTotp(p.id); await asMigrator((c) => c.query(update))
    const c = w.admin(); expect((await c.post('/admin/auth/login', { email: p.email, password: PASSWORD })).body.csrfToken).toBeTruthy()
    // The old secret is gone: worth nothing as a proof, for turning it on or for turning it off.
    expect((await c.post('/admin/auth/reauth', { code: old })).body.code).toBe('PASSWORD_WRONG')
    expect((await c.post('/admin/auth/second-factor/enable', { code: old })).body.code).toBe('INVALID_STATE')
    expect((await c.post('/admin/auth/second-factor/disable', { code: p.recovery[0] })).body.code).toBe('INVALID_STATE')
  })
  it('the proof before a sensitive action is the password; a wrong one does not end the session, and ten are the limit', async () => {
    const p = await w.staff('support'), s: string[] = []
    for (let i = 0; i < 9; i++) s.push((await p.client.post('/admin/auth/reauth', i % 2 ? { code: '123456' } : { password: 'wrong-password-here' })).body.code)
    expect(new Set(s)).toEqual(new Set(['PASSWORD_WRONG']))
    expect((await p.client.get('/admin/me')).status).toBe(200)
    expect((await p.client.post('/admin/auth/reauth', { password: PASSWORD })).status).toBe(200)
    expect((await p.client.post('/admin/auth/reauth', { password: PASSWORD })).status).toBe(429)
    expect((await audit(p.id)).filter((a) => a.action === 'staff.reauth' && a.result === 'FAILED')).toHaveLength(9)
  })
})

describe('sign-in with a second factor', () => {
  it('the password alone opens nothing', async () => {
    const p = await w.staff('support', { phone: true }), c = w.admin()
    const r = await c.post('/admin/auth/login', { email: p.email.toUpperCase(), password: PASSWORD })
    expect(r.status).toBe(200); expect(r.headers['set-cookie']).toBeUndefined()
    c.cookie = `__Host-fadm=${r.body.ticket}`
    expect((await c.get('/admin/me')).status).toBe(401)
  })
  it('both steps give a strict, short session', async () => {
    const p = await w.staff('support', { phone: true }), { client, ticket } = await ticketFor(p)
    const r = await client.post('/admin/auth/mfa', { ticket, code: await w.freshTotp(p.id) })
    const cookie = String(r.headers['set-cookie'])
    for (const f of ['__Host-fadm=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(cookie).toContain(f)
    const me = (await client.get('/admin/me')).body
    expect(me).toMatchObject({ id: p.id, email: p.email, role: 'support' }); expect(me.permissions).toContain('orders.read'); expect(me.permissions).not.toContain('staff.manage')
  })
  it('wrong password, unknown, invited and suspended accounts give the same answer', async () => {
    const [ok, gone] = [await w.staff('support'), await w.staff('support')]
    await fresh(owner); expect((await owner.client.post(`/admin/staff/${gone.id}/suspend`, { version: await version(gone.id), reason: 'left the shop' })).status).toBe(200)
    const inv = await owner.client.post('/admin/staff', { email: `inv-${Date.now()}@fesgheli.test`, fullName: 'New One', role: 'support' })
    const bodies = []
    for (const [email, password] of [[ok.email, 'wrong-password-here'], ['nobody@fesgheli.test', PASSWORD], [gone.email, PASSWORD], [inv.body.staff.email, PASSWORD]]) { const r = await w.admin().post('/admin/auth/login', { email, password }); const { requestId: _r, ...b } = r.body; bodies.push(JSON.stringify([r.status, b])) }
    expect(new Set(bodies).size).toBe(1); expect(bodies[0]).toContain('INVALID_CREDENTIALS')
  })
  it('an unknown account takes about as long as a real one', async () => {
    const p = await w.staff('support'), time = async (email: string) => { const t = performance.now(); await w.admin().post('/admin/auth/login', { email, password: 'wrong-password-here' }); return performance.now() - t }
    const a: number[] = [], b: number[] = []
    for (let i = 0; i < 4; i++) { a.push(await time(p.email)); b.push(await time(`nobody${i}@fesgheli.test`)) }
    const mid = (l: number[]) => l.sort((x, y) => x - y)[1]!
    expect(mid(b) / mid(a)).toBeGreaterThan(0.5); expect(mid(b) / mid(a)).toBeLessThan(2)
  })
  it('five failures start a delay for that place; the right password does not get around it; elsewhere it works', async () => {
    const p = await w.staff('support'), c = w.admin(), s: number[] = []
    for (let i = 0; i < 6; i++) s.push((await c.post('/admin/auth/login', { email: p.email, password: 'wrong-password-here' })).status)
    expect(s).toEqual([401, 401, 401, 401, 401, 429])
    const r = await c.post('/admin/auth/login', { email: p.email, password: PASSWORD })
    expect(r.status).toBe(429); expect(Number(r.headers['retry-after'])).toBeGreaterThan(50); expect(Number(r.headers['retry-after'])).toBeLessThanOrEqual(60)
    expect((await w.admin().post('/admin/auth/login', { email: p.email, password: PASSWORD })).status).toBe(200)
    expect((await events(p.id)).filter((e) => e.kind === 'staff_login_failed')).toHaveLength(5)
  })
  it('the delay grows to 15 minutes and stops there', async () => {
    const p = await w.staff('support'), c = w.admin(), r = w.app.get(RedisService).client, pre = r.options.keyPrefix!, waits: number[] = []
    for (let i = 0; i < 12; i++) {
      const res = await new LoginThrottle(w.app.get(RedisService), testEnv({ REDIS_KEY_PREFIX: pre })).attempt(p.email, null, { requestId: 't', ip: c.ip, userAgent: null }).then(() => 0, () => 1)
      expect(res).toBe(0)
      for (const k of await r.keys(`${pre}login:w:*${c.ip}`)) { waits.push(Math.round((await r.pttl(k.slice(pre.length))) / 60_000)); await r.del(k.slice(pre.length)) }
    }
    expect(waits).toEqual([1, 2, 4, 8, 15, 15, 15, 15])
  })
  it('strangers cannot keep a person out of the browser they always use', async () => {
    const p = await w.staff('support'), t = w.app.get(LoginThrottle)
    for (let i = 0; i < 50; i++) await t.attempt(p.email, null, { requestId: 't', ip: `10.9.${i}.1`, userAgent: null })
    expect((await w.admin().post('/admin/auth/login', { email: p.email, password: PASSWORD })).status).toBe(429)
    await w.login(p, p.client) // carries the mark of the earlier sign-in
    const q = await w.staff('support'); q.client.extras = p.client.extras // the mark is worth nothing for another account
    for (let i = 0; i < 50; i++) await t.attempt(q.email, null, { requestId: 't', ip: `10.9.${i}.1`, userAgent: null })
    expect((await q.client.post('/admin/auth/login', { email: q.email, password: PASSWORD })).status).toBe(429)
  })
  it('the mark of a browser ends with the password, and its sign-in does not help an attacker', async () => {
    const p = await w.staff('support'), t = w.app.get(LoginThrottle)
    for (let i = 0; i < 50; i++) await t.attempt(p.email, null, { requestId: 't', ip: `10.9.${i}.1`, userAgent: null })
    await w.login(p, p.client)
    await expect(t.attempt(p.email, null, { requestId: 't', ip: '10.8.0.1', userAgent: null })).rejects.toMatchObject({ status: 429 })
    await asMigrator((c) => c.query('UPDATE staff_users SET password_changed_at = now() WHERE id=$1', [p.id]))
    expect((await p.client.post('/admin/auth/login', { email: p.email, password: PASSWORD })).status).toBe(429)
  })
  it('a delay is recorded even if the password was right', async () => {
    const p = await w.staff('support', { phone: true }), c = w.admin()
    for (let i = 0; i < 5; i++) await c.post('/admin/auth/login', { email: p.email, password: PASSWORD })
    expect(await events(p.id)).toContainEqual({ kind: 'staff_login_delayed', severity: 'WARNING' })
  })
  it('parallel guesses cannot get past the limit', async () => {
    const p = await w.staff('support'), c = w.admin()
    const r = await Promise.all(Array.from({ length: 10 }, () => c.post('/admin/auth/login', { email: p.email, password: 'wrong-password-here' })))
    expect([count(r, 401), count(r, 429)]).toEqual([5, 5])
  })
  it('one address gets ten tries, over all accounts', async () => {
    const c = w.admin(), s = []; for (let i = 0; i < 11; i++) s.push(await c.post('/admin/auth/login', { email: `x${i}@fesgheli.test`, password: 'wrong-password-here' }))
    expect(s.at(-1)!.status).toBe(429); expect(count(s, 401)).toBe(10)
  })
})

describe('second factor', () => {
  it('is turned on by its first code; other devices are signed out, and the password alone is not enough any more', async () => {
    const p = await w.staff('support'), other = w.admin(); await w.login(p, other)
    const begun = await p.client.post('/admin/auth/second-factor'); expect(begun.body.otpauthUri).toMatch(/^otpauth:\/\/totp\/Fesgheli%3A.*secret=[A-Z2-7]{32}&/)
    // Begun is not on: a phone that was never connected locks nobody out.
    expect((await w.admin().post('/admin/auth/login', { email: p.email, password: PASSWORD })).body.csrfToken).toBeTruthy()
    expect((await p.client.post('/admin/auth/recovery-codes')).body.code).toBe('INVALID_STATE')
    expect((await p.client.post('/admin/auth/second-factor/enable', { code: 'AAAAA-AAAAA' })).body.code).toBe('MFA_INVALID')
    const on = await p.client.post('/admin/auth/second-factor/enable', { code: await w.totp(p.id) }); expect(on.body.recoveryCodes).toHaveLength(10)
    expect([(await p.client.get('/admin/me')).body.mfaEnabled, (await other.get('/admin/me')).status]).toEqual([true, 401])
    expect((await w.admin().post('/admin/auth/login', { email: p.email, password: PASSWORD })).body.csrfToken).toBeUndefined()
    expect(await events(p.id)).toContainEqual({ kind: 'staff_mfa_enabled', severity: 'WARNING' })
    // The secret in use cannot be replaced from an open session.
    for (const path of ['', '/enable']) expect((await p.client.post(`/admin/auth/second-factor${path}`, path ? { code: '123456' } : {})).body.code).toBe('INVALID_STATE')
  })
  it.each([['recovery-codes', {}], ['password', { currentPassword: PASSWORD, newPassword: NEXT }], ['second-factor', {}], ['second-factor/enable', { code: '123456' }]])('a session that ends while its request waits changes nothing: %s', async (path, body) => {
    const p = await w.staff('support'), late = w.admin(); await w.login(p, late); const was = await w.db.staffUser.findUniqueOrThrow({ where: { id: p.id } })
    await asMigrator(async (q) => { // the owner of the account turns the phone on in the other browser, in the same moment
      await q.query('BEGIN'); await q.query(`UPDATE staff_users SET totp_secret_enc='x', mfa_enrolled_at=now() WHERE id=$1`, [p.id])
      await q.query(`UPDATE staff_sessions SET revoked_at=now(), revoked_reason='LOGOUT_ALL' WHERE staff_id=$1 AND id=(SELECT id FROM staff_sessions WHERE staff_id=$1 ORDER BY created_at DESC LIMIT 1)`, [p.id])
      const going = late.post(`/admin/auth/${path}`, body)
      for (let i = 0; !(await q.query('SELECT 1 FROM pg_locks WHERE NOT granted AND transactionid = pg_current_xact_id()::xid')).rowCount; i++) { if (i > 200) throw new Error('the request never waited'); await new Promise((d) => setTimeout(d, 20)) }
      await q.query('COMMIT'); expect((await going).status).toBe(401)
    })
    expect(await w.db.staffUser.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ passwordHash: was.passwordHash, recoveryCodeHashes: [], totpSecretEnc: new Uint8Array(Buffer.from('x')) })
  })
  it('where it is on, the password is no proof', async () => {
    const p = await w.staff('support', { phone: true })
    expect((await p.client.post('/admin/auth/reauth', { password: PASSWORD })).body.code).toBe('MFA_INVALID')
    expect((await p.client.post('/admin/auth/reauth', { password: PASSWORD, code: 'AAAAA-AAAAA' })).body.code).toBe('MFA_INVALID')
  })
  it('is turned off only with a code; then the password is enough, and old codes are dead', async () => {
    const p = await w.staff('support', { phone: true }), t = await ticketFor(p)
    expect((await p.client.post('/admin/auth/second-factor/disable', { code: 'AAAAA-AAAAA' })).body.code).toBe('MFA_INVALID')
    expect((await p.client.post('/admin/auth/second-factor/disable', {})).status).toBe(422)
    expect((await p.client.post('/admin/auth/second-factor/disable', { code: p.recovery[0] })).status).toBe(204)
    expect((await t.client.post('/admin/auth/mfa', { ticket: t.ticket, code: p.recovery[1] })).body.code).toBe('LOGIN_EXPIRED')
    await w.login(p, w.admin()); expect((await p.client.get('/admin/me')).body.mfaEnabled).toBe(false)
    expect(await events(p.id)).toContainEqual({ kind: 'staff_mfa_disabled', severity: 'WARNING' })
  })
  it('turning it on needs a recent proof', async () => {
    const p = await w.staff('support'); await age('staff_sessions', 'mfa_verified_at', p.id, '11 minutes')
    for (const path of ['', '/enable']) expect((await p.client.post(`/admin/auth/second-factor${path}`, { code: '123456' })).body.code).toBe('REAUTH_REQUIRED')
  })
  it('a code works once, for two sign-ins at the same moment too', async () => {
    const p = await w.staff('support', { phone: true }), a = await ticketFor(p), b = await ticketFor(p), code = await w.freshTotp(p.id)
    const r = await Promise.all([a, b].map((x) => x.client.post('/admin/auth/mfa', { ticket: x.ticket, code })))
    expect([count(r, 200), count(r, 401)]).toEqual([1, 1])
    const d = await ticketFor(p); expect((await d.client.post('/admin/auth/mfa', { ticket: d.ticket, code })).body.code).toBe('MFA_INVALID')
  })
  it('one ticket opens one session, and allows five attempts', async () => {
    const p = await w.staff('support', { phone: true }), a = await ticketFor(p), codes = p.recovery
    const r = await Promise.all(codes.slice(0, 3).map((code) => a.client.copy().post('/admin/auth/mfa', { ticket: a.ticket, code })))
    expect(count(r, 200)).toBe(1)
    const b = await ticketFor(p)
    for (let i = 0; i < 5; i++) expect((await b.client.post('/admin/auth/mfa', { ticket: b.ticket, code: 'AAAAA-AAAAA' })).body.code).toBe('MFA_INVALID')
    expect((await b.client.post('/admin/auth/mfa', { ticket: b.ticket, code: await w.freshTotp(p.id) })).body.code).toBe('LOGIN_EXPIRED')
  })
  it('a recovery code works once and is reported', async () => {
    const p = await w.staff('support', { phone: true })
    for (const want of [200, 401]) { const t = await ticketFor(p); expect((await t.client.post('/admin/auth/mfa', { ticket: t.ticket, code: p.recovery[0]!.toLowerCase().replace('-', '') })).status).toBe(want) }
    expect(await events(p.id)).toContainEqual({ kind: 'staff_recovery_code_used', severity: 'WARNING' })
  })
  it('ten codes per quarter of an hour, over all tickets', async () => {
    const p = await w.staff('support', { phone: true }), s: number[] = []
    for (let i = 0; i < 2; i++) { const t = await ticketFor(p); for (let j = 0; j < 5; j++) s.push((await t.client.post('/admin/auth/mfa', { ticket: t.ticket, code: 'AAAAA-AAAAA' })).status) }
    const t = await ticketFor(p); s.push((await t.client.post('/admin/auth/mfa', { ticket: t.ticket, code: 'AAAAA-AAAAA' })).status)
    expect(s).toEqual([...Array<number>(10).fill(401), 429])
  })
  it('a ticket dies when the account is suspended or the password changes', async () => {
    const p = await w.staff('support', { phone: true }), t = await ticketFor(p)
    await fresh(owner); await owner.client.post(`/admin/staff/${p.id}/suspend`, { version: await version(p.id), reason: 'left the shop' })
    expect((await t.client.post('/admin/auth/mfa', { ticket: t.ticket, code: p.recovery[0] })).body.code).toBe('LOGIN_EXPIRED')
    const q = await w.staff('support', { phone: true }), u = await ticketFor(q)
    expect((await q.client.post('/admin/auth/password', { currentPassword: PASSWORD, newPassword: NEXT })).status).toBe(204)
    expect((await u.client.post('/admin/auth/mfa', { ticket: u.ticket, code: q.recovery[0] })).body.code).toBe('LOGIN_EXPIRED')
  })
  it('the secret and the recovery codes are not readable in the database', async () => {
    const p = await w.staff('support', { phone: true }), row = await asApp(async (c) => JSON.stringify((await c.query('SELECT s.*, encode(totp_secret_enc,\'escape\') e FROM staff_users s WHERE id=$1', [p.id])).rows))
    for (const s of [...p.recovery, ...p.recovery.map((x) => x.replace('-', '')), PASSWORD]) expect(row).not.toContain(s)
  })
})

describe('sessions of staff', () => {
  it.each([['expires_at', '1 second'], ['last_seen_at', '30 minutes']])('end by time: %s', async (col, by) => { const p = await w.staff('support'); await age('staff_sessions', col, p.id, by); expect((await p.client.get('/admin/me')).status).toBe(401) })
  it('at most three, and the fourth is reported', async () => {
    const p = await w.staff('support'); for (let i = 0; i < 3; i++) await w.login(p, w.admin())
    expect((await asApp((c) => c.query('SELECT 1 FROM staff_sessions WHERE staff_id=$1 AND revoked_at IS NULL', [p.id]))).rowCount).toBe(3)
    expect((await p.client.get('/admin/me')).status).toBe(401)
    expect(await events(p.id)).toContainEqual({ kind: 'staff_session_limit', severity: 'WARNING' })
  })
  it('a repeated proof changes the token; the old one may read for ten seconds, never write', async () => {
    const p = await w.staff('support'), old = p.client.copy()
    await fresh(p); expect(p.client.cookie).not.toBe(old.cookie)
    expect((await old.copy().get('/admin/me')).status).toBe(200)
    expect((await old.copy().post('/admin/auth/logout')).status).toBe(401)
    expect((await p.client.get('/admin/me')).status).toBe(401) // the write counted as theft: everything ended
    expect(await events(p.id)).toContainEqual({ kind: 'staff_token_reuse', severity: 'CRITICAL' })
  })
  it('a rotated token used later ends every session, reported once', async () => {
    const p = await w.staff('support'), old = p.client.copy(), other = w.admin(); await w.login(p, other); await fresh(p)
    // The trigger forbids moving the end of a session, even for the owner of the table. Only a test may switch it off.
    await asMigrator((c) => c.query(`BEGIN; ALTER TABLE staff_sessions DISABLE TRIGGER staff_session_final; UPDATE staff_sessions SET revoked_at = now() - interval '11 seconds' WHERE staff_id='${p.id}' AND revoked_reason='ROTATED'; ALTER TABLE staff_sessions ENABLE TRIGGER staff_session_final; COMMIT`))
    await Promise.all(Array.from({ length: 5 }, () => old.copy().get('/admin/me')))
    expect([(await p.client.get('/admin/me')).status, (await other.get('/admin/me')).status]).toEqual([401, 401])
    expect((await events(p.id)).filter((e) => e.kind === 'staff_token_reuse')).toHaveLength(1)
    // The old token is no weapon: after a new sign-in it does nothing.
    await w.login(p, p.client); await old.copy().get('/admin/me')
    expect((await p.client.get('/admin/me')).status).toBe(200)
  })
  it('two confirmations at once leave one working session', async () => {
    const p = await w.staff('support', { phone: true }); await w.freshTotp(p.id)
    const clients = [p.client.copy(), p.client.copy()], r = await Promise.all(clients.map((c, i) => c.post('/admin/auth/reauth', { code: p.recovery[i] })))
    expect(count(r, 200)).toBe(1)
    expect((await asApp((c) => c.query('SELECT 1 FROM staff_sessions WHERE staff_id=$1 AND revoked_at IS NULL', [p.id]))).rowCount).toBeLessThanOrEqual(1)
  })
  it('the devices of a colleague cannot be seen or ended', async () => {
    const [a, b] = [await w.staff('support'), await w.staff('support')], id = (await b.client.get('/admin/me/sessions')).body[0].id
    expect((await a.client.del(`/admin/me/sessions/${id}`)).status).toBe(404); expect((await b.client.get('/admin/me')).status).toBe(200)
    expect((await a.client.get('/admin/me/sessions')).body).toHaveLength(1)
  })
  it('sign out everywhere', async () => { const p = await w.staff('support'), o = w.admin(); await w.login(p, o); expect((await p.client.post('/admin/auth/logout-all')).status).toBe(204); expect((await o.get('/admin/me')).status).toBe(401) })
})

describe('own password', () => {
  const next = NEXT
  it('change ends all sessions; the old password is dead', async () => {
    const p = await w.staff('support'), o = w.admin(); await w.login(p, o)
    expect((await p.client.post('/admin/auth/password', { currentPassword: PASSWORD, newPassword: next })).status).toBe(204)
    expect((await o.get('/admin/me')).status).toBe(401)
    expect((await w.admin().post('/admin/auth/login', { email: p.email, password: PASSWORD })).status).toBe(401)
    await w.login(p, w.admin(), next)
    expect((await audit(p.id)).at(-1)).toMatchObject({ action: 'staff.password_change', result: 'SUCCESS', staff_id: p.id })
  })
  it('needs the current one, and a good new one', async () => {
    const p = await w.staff('support')
    expect((await p.client.post('/admin/auth/password', { currentPassword: 'not-the-password', newPassword: next })).body.errors).toEqual([{ field: 'currentPassword', code: 'WRONG' }])
    for (const bad of ['short', 'zxcvbnmzxcvbnm', 'fesgheli-shop-1']) expect((await p.client.post('/admin/auth/password', { currentPassword: PASSWORD, newPassword: bad })).status).toBe(422)
    expect((await p.client.get('/admin/me')).status).toBe(200)
  })
  it('without a second factor the present password is proof enough, however old the session', async () => {
    const p = await w.staff('support'); await age('staff_sessions', 'mfa_verified_at', p.id, '11 minutes')
    expect((await p.client.post('/admin/auth/password', { currentPassword: PASSWORD, newPassword: next })).status).toBe(204)
  })
  it('needs a second factor from the last ten minutes; so do recovery codes', async () => {
    const p = await w.staff('support', { phone: true }); await age('staff_sessions', 'mfa_verified_at', p.id, '11 minutes')
    for (const [path, body] of [['/admin/auth/password', { currentPassword: PASSWORD, newPassword: next }], ['/admin/auth/recovery-codes', {}]] as const) expect((await p.client.post(path, body)).body.code).toBe('REAUTH_REQUIRED')
    await fresh(p)
    const r = await p.client.post('/admin/auth/recovery-codes'); expect(r.body.recoveryCodes).toHaveLength(10)
    const t = await ticketFor(p); expect((await t.client.post('/admin/auth/mfa', { ticket: t.ticket, code: p.recovery[0] })).status).toBe(401)
  })
})

describe('invitation and reset', () => {
  const invite = async (role = 'support') => { await fresh(owner); const email = `i${Math.random().toString(36).slice(2)}@fesgheli.test`; const r = await owner.client.post('/admin/staff', { email, fullName: 'Someone New', role }); expect(r.status).toBe(201); return { email, token: r.body.setupToken as string, id: r.body.staff.id as string } }
  it('the link works once and needs a good password', async () => {
    const i = await invite(), c = w.admin()
    const info = await c.post('/admin/auth/setup/info', { token: i.token }); expect(info.body).toEqual({ email: i.email, fullName: 'Someone New' })
    expect((await c.post('/admin/auth/setup/finish', { token: i.token, password: 'zxcvbnmzxcvbnm' })).status).toBe(422)
    const both = await Promise.all([1, 2].map(async () => c.copy().post('/admin/auth/setup/finish', { token: i.token, password: PASSWORD })))
    expect([count(both, 204), count(both, 404)]).toEqual([1, 1])
    expect((await c.post('/admin/auth/setup/info', { token: i.token })).status).toBe(404)
  })
  it('belongs to the first browser: the second one learns nothing and is reported', async () => {
    const i = await invite(), first = w.admin(), spy = w.admin()
    expect((await first.post('/admin/auth/setup/info', { token: i.token })).status).toBe(200)
    expect((await first.post('/admin/auth/setup/info', { token: i.token })).status).toBe(200) // reload
    const seen = await spy.post('/admin/auth/setup/info', { token: i.token }); expect([seen.status, seen.body.code]).toEqual([404, 'SETUP_LINK_INVALID'])
    expect((await spy.post('/admin/auth/setup/finish', { token: i.token, password: PASSWORD })).status).toBe(404)
    expect((await first.post('/admin/auth/setup/finish', { token: i.token, password: PASSWORD })).status).toBe(204)
    expect((await events(i.id)).map((e) => e.kind)).toEqual(['staff_setup_opened', 'staff_setup_opened_elsewhere', 'staff_setup_opened_elsewhere']) // opening and finishing
  })
  it('is not given away before the browser has shown its cookie: a lost answer locks nobody out', async () => {
    const i = await invite(), lost = w.admin(); lost.repeatSetup = false
    const one = await lost.post('/admin/auth/setup/info', { token: i.token }); expect([one.status, one.body.code, one.text.includes(i.email)]).toEqual([409, 'SETUP_RETRY', false])
    const both = w.admin(); both.repeatSetup = false // two at once from a new browser: nothing is bound yet
    await Promise.all([both.post('/admin/auth/setup/info', { token: i.token }), both.post('/admin/auth/setup/info', { token: i.token })])
    expect((await both.post('/admin/auth/setup/info', { token: i.token })).status).toBe(200)
    expect((await events(i.id)).map((e) => e.kind)).toEqual(['staff_setup_opened'])
  })
  it('an expired link and a made-up link are the same', async () => {
    const i = await invite(); await asMigrator((c) => c.query(`UPDATE staff_users SET setup_expires_at=now() WHERE id=$1`, [i.id]))
    for (const token of [i.token, 'A'.repeat(43), 'x']) expect((await w.admin().post('/admin/auth/setup/info', { token })).body.code).toBe('SETUP_LINK_INVALID')
  })
  it('an email is used once', async () => { const i = await invite(); expect((await owner.client.post('/admin/staff', { email: i.email, fullName: 'Again', role: 'support' })).body.code).toBe('EMAIL_IN_USE') })
  it('reset ends sessions and voids password, authenticator and recovery codes', async () => {
    const p = await w.staff('support', { phone: true }); await fresh(owner)
    const r = await owner.client.post(`/admin/staff/${p.id}/reset-access`, { version: await version(p.id), reason: 'lost phone' })
    expect(r.status).toBe(200); expect(r.body.staff).toMatchObject({ status: 'INVITED', mfaEnrolledAt: null })
    expect(await w.db.staffUser.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ passwordHash: null, totpSecretEnc: null, recoveryCodeHashes: [] })
    expect((await p.client.get('/admin/me')).status).toBe(401)
    expect((await w.admin().post('/admin/auth/login', { email: p.email, password: PASSWORD })).status).toBe(401)
    expect((await audit(p.id)).at(-1)).toMatchObject({ action: 'staff.access_reset', staff_id: owner.id, reason: 'lost phone' })
  })
})

describe('changing people and roles', () => {
  it('a role change ends the sessions and counts at once', async () => {
    const p = await w.staff('support'); await fresh(owner)
    const r = await owner.client.put(`/admin/staff/${p.id}/role`, { version: await version(p.id), role: 'auditor' }); expect(r.body.roleCode).toBe('auditor')
    expect((await p.client.get('/admin/me')).status).toBe(401)
    await w.login(p, p.client); expect((await p.client.get('/admin/me')).body.permissions).toContain('audit.read')
    expect((await audit(p.id)).filter((a) => a.action === 'staff.role_change')).toMatchObject([{ before: { role: 'support' }, after: { role: 'auditor' }, staff_id: owner.id, actor_role: 'owner', result: 'SUCCESS' }])
  })
  it('a stale page changes nothing', async () => { const p = await w.staff('support'); await fresh(owner); expect((await owner.client.put(`/admin/staff/${p.id}/role`, { version: 99, role: 'auditor' })).body.code).toBe('VERSION_CONFLICT') })
  it('nobody changes their own account', async () => { await fresh(owner); for (const r of [await owner.client.put(`/admin/staff/${owner.id}/role`, { version: 1, role: 'support' }), await owner.client.post(`/admin/staff/${owner.id}/suspend`, { version: 1, reason: 'mistake' }), await owner.client.post(`/admin/staff/${owner.id}/reset-access`, { version: 1, reason: 'mistake' })]) expect(r.body.code).toBe('NOT_YOURSELF') })
  it('two owners who suspend each other at the same moment: one stays', async () => {
    const [a, b] = [await w.staff('owner'), await w.staff('owner')], [va, vb] = [await version(a.id), await version(b.id)]
    const r = await Promise.all([a.client.post(`/admin/staff/${b.id}/suspend`, { version: vb, reason: 'race' }), b.client.post(`/admin/staff/${a.id}/suspend`, { version: va, reason: 'race' })])
    expect(count(r, 200)).toBe(1); expect([401, 403]).toContain(r.find((x) => x.status !== 200)!.status)
  })
  it('permissions of a role: counted from the next request, owner-only ones refused, a stale list refused', async () => {
    const p = await w.staff('content'), before = (await owner.client.get('/admin/roles')).body.find((r: { code: string }) => r.code === 'content').permissions as string[]
    const put = async (expected: string[], permissions: string[], code = 'content') => { await fresh(owner); return owner.client.put(`/admin/roles/${code}/permissions`, { expected, permissions }) }
    expect((await p.client.get('/admin/audit')).status).toBe(403)
    expect((await put(before, [...before, 'audit.read'])).status).toBe(204)
    expect((await p.client.get('/admin/audit')).status).toBe(200)
    expect((await put(before, [])).body.code).toBe('VERSION_CONFLICT')
    expect((await put([...before, 'audit.read'], before)).status).toBe(204)
    expect((await p.client.get('/admin/audit')).status).toBe(403)
    expect((await put(before, [...before, 'staff.manage'])).body.errors[0].code).toBe('OWNER_ONLY')
    expect((await put([], ['audit.read'], 'owner')).status).toBe(409)
    expect((await put(before, ['root'])).status).toBe(422); expect((await put([], [], 'nobody')).status).toBe(404)
  })
  it('even a planted owner-only right in the database gives nothing', async () => {
    const p = await w.staff('content'); await asApp((c) => c.query(`INSERT INTO role_permissions VALUES ('content','staff.manage')`))
    try { expect((await p.client.get('/admin/staff')).status).toBe(403) } finally { await asApp((c) => c.query(`DELETE FROM role_permissions WHERE role_code='content' AND permission_code='staff.manage'`)) }
  })
  it('a right that the code no longer knows does not block editing the role', async () => {
    await asApp((c) => c.query(`INSERT INTO role_permissions VALUES ('content','old.removed')`)); await fresh(owner)
    const now = (await owner.client.get('/admin/roles')).body.find((r: { code: string }) => r.code === 'content').permissions
    expect(now).not.toContain('old.removed')
    expect((await owner.client.put('/admin/roles/content/permissions', { expected: now, permissions: now })).status).toBe(204)
    expect((await asApp((c) => c.query(`SELECT 1 FROM role_permissions WHERE permission_code='old.removed'`))).rowCount).toBe(0)
  })
  it('signing out and being suspended at the same moment never fails', async () => {
    await fresh(owner)
    const people = await Promise.all(Array.from({ length: 6 }, () => w.staff('support')))
    for (const p of people) {
      const v = await version(p.id), r = await Promise.all([owner.client.post(`/admin/staff/${p.id}/suspend`, { version: v, reason: 'race' }), p.client.post('/admin/auth/logout-all')])
      expect(r[0].status).toBe(200); expect([204, 401]).toContain(r[1].status)
    }
  })
  it('sensitive actions need a fresh proof', async () => { const o = await w.staff('owner'); await age('staff_sessions', 'mfa_verified_at', o.id, '11 minutes'); expect((await o.client.post('/admin/staff', { email: 'a@b.test', fullName: 'xx', role: 'support' })).body.code).toBe('REAUTH_REQUIRED'); expect((await o.client.get('/admin/staff')).status).toBe(200) })
  it('blocking a customer ends the sessions and stops new ones; unblocking allows them', async () => {
    const m = await w.staff('manager'), k = await w.customer()
    expect((await m.client.post(`/admin/customers/${k.id}/block`, { reason: 'fraud' })).status).toBe(204)
    expect((await k.client.get('/me')).status).toBe(401)
    expect((await m.client.post(`/admin/customers/${k.id}/block`, { reason: 'fraud' })).body.code).toBe('INVALID_STATE')
    const again = w.shop(); const r = w.app.get(RedisService).client, pre = r.options.keyPrefix!
    const clear = async () => { for (const key of await r.keys(`${pre}otp:gap:*`)) await r.del(key.slice(pre.length)) }
    await clear(); await again.post('/auth/otp/request', { phone: k.phone })
    const v = await again.post('/auth/otp/verify', { phone: k.phone, code: w.codeFor(k.phone) }); expect([v.status, v.body.code, v.headers['set-cookie']]).toEqual([403, 'ACCOUNT_BLOCKED', undefined])
    expect((await m.client.post(`/admin/customers/${k.id}/unblock`, { reason: 'mistake' })).status).toBe(204)
    await clear(); expect((await w.customer(k.phone)).id).toBe(k.id)
    expect((await audit(k.id)).map((a) => a.action)).toEqual(['customer.block', 'customer.unblock'])
    expect((await m.client.post('/admin/customers/3f0c2a52-6b1e-4d1c-9a51-0f5b7a3f8f11/block', { reason: 'x y z' })).status).toBe(404)
  })
})

describe('first owner', () => {
  const run = (...args: string[]) => { try { return { code: 0, out: execFileSync(process.execPath, ['dist/staff/create-owner-cli.js', ...args], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ADMIN_ORIGINS: 'http://localhost:3101', MIGRATE_DATABASE_URL: undefined } }) } } catch (e) { const x = e as { status: number; stderr: string }; return { code: x.status, out: x.stderr } } }
  it('the command refuses while an owner exists, and resets a lost access', async () => {
    expect(run('--email', 'new@fesgheli.test', '--name', 'New Owner')).toMatchObject({ code: 1, out: expect.stringContaining('an owner already exists') })
    expect(run('--email', 'nobody@fesgheli.test', '--reset').code).toBe(1)
    const o = await w.staff('owner'), r = run('--email', o.email, '--reset')
    expect(r.code).toBe(0); const token = /#([\w-]{43})/.exec(r.out)![1]
    expect((await o.client.get('/admin/me')).status).toBe(401)
    expect((await w.admin().post('/admin/auth/setup/info', { token })).body.email).toBe(o.email)
    expect(await events(o.id)).toContainEqual({ kind: 'owner_reset_by_command', severity: 'CRITICAL' })
  }, 60_000) // starts the command three times
  it('creates exactly one when there is none', async () => {
    const saved = await w.db.staffUser.findMany({ where: { roleCode: 'owner' }, select: { id: true } }), ids = saved.map((s) => s.id)
    const made = await w.db.$transaction(async (tx) => {
      await tx.staffUser.updateMany({ where: { id: { in: ids } }, data: { roleCode: 'support' } })
      return ids.length
    })
    try {
      const boot = () => w.app.get(StaffAdmin).bootstrapOwner({ email: `first${Math.random()}@fesgheli.test`, fullName: 'First Owner' }, false, { requestId: 't', ip: null, userAgent: null })
      const r = await Promise.allSettled([boot(), boot(), boot()])
      expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    } finally { await w.db.staffUser.updateMany({ where: { id: { in: ids } }, data: { roleCode: 'owner' } }) }
    expect(made).toBeGreaterThan(0)
  })
})

it('the audit trail says who, what, when, from where, and with which result', async () => {
  const p = await w.staff('auditor')
  await p.client.get('/admin/staff')
  const denied = (await p.client.get('/admin/audit?action=access.denied&staffId=' + p.id)).body.items
  expect(denied[0]).toMatchObject({ staffId: p.id, actorRole: 'auditor', action: 'access.denied', entityId: 'staff.manage', result: 'DENIED', ip: p.client.ip })
  expect(denied[0].requestId).toMatch(/^req_/)
  const page = (await p.client.get('/admin/audit?limit=2')).body; expect(page.items).toHaveLength(2)
  const next = (await p.client.get(`/admin/audit?limit=2&cursor=${page.nextCursor}`)).body; expect(Number(next.items[0].id)).toBeLessThan(Number(page.items[1].id))
  expect((await p.client.get('/admin/security-events?limit=5')).body.items).toHaveLength(5)
  for (const q of ['limit=1000', 'cursor=x', 'cursor=-1', "action=x' OR 1", 'evil=1']) expect((await p.client.get(`/admin/audit?${q}`)).status).toBe(422)
})

it('what a person types into a reason is cleaned before it is kept for ever', async () => {
  const m = await w.staff('manager'), k = await w.customer(), secret = 'q'.repeat(43)
  expect((await m.client.post(`/admin/customers/${k.id}/block`, { reason: `تماس با ۰۹۱۲ ۳۴۵ ۶۷۸۹ و 98912-345-6789، a.b@example.com, token=${secret}` })).status).toBe(204)
  const [row] = await asApp(async (c) => (await c.query('SELECT reason, before, after FROM audit_logs WHERE entity_id=$1', [k.id])).rows)
  expect(row).toEqual({ reason: expect.stringMatching(/^تماس با \[phone\] و \[phone\]، \[email\], token=\[redacted\]$/), before: { status: 'ACTIVE' }, after: { status: 'BLOCKED' } })
})
it('no password, code, token or email reaches the logs or the audit trail', async () => {
  const p = await w.staff('support', { phone: true }); await w.admin().post('/admin/auth/login', { email: p.email, password: 'typed-wrong-password' })
  await new Promise((r) => setTimeout(r, 100))
  const trail = await asApp(async (c) => JSON.stringify([(await c.query('SELECT * FROM audit_logs')).rows, (await c.query('SELECT * FROM security_events')).rows]))
  for (const text of [log.text(), trail]) for (const s of [PASSWORD, 'typed-wrong-password', p.email, p.client.cookie.split('=')[1]!, p.client.csrf, ...p.recovery]) expect(text).not.toContain(s)
  expect(newIp()).toMatch(/^10\./)
})
