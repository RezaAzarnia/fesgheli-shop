import { argon2Sync } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import { knownBrowser, knownBrowserId } from '../../src/access/cookies.js'
import { ALL_PERMISSIONS, DEFAULT_ROLES, isPermission, OWNER_ONLY } from '../../src/access/permissions.js'
import { hashPassword, PasswordBusyError, passwordProblem, verifyPassword } from '../../src/auth/password.js'
import { maskPhone, normalisePhone } from '../../src/auth/phone.js'
import { CUSTOMER_LIMITS, sessionState, STAFF_LIMITS } from '../../src/auth/session-rules.js'
import { decrypt, encrypt, mac, newToken, safeEqual } from '../../src/common/tokens.js'
import { base32, matchTotp, newRecoveryCodes, totpAt } from '../../src/auth/totp.js'

describe('mobile numbers', () => {
  it.each(['09123456789', '9123456789', '+989123456789', '00989123456789', '989123456789', '0912 345 6789', '۰۹۱۲۳۴۵۶۷۸۹', '٠٩١٢٣٤٥٦٧٨٩', '0912-345-6789', '\u200e09123456789'])('%s is one number', (v) => expect(normalisePhone(v)).toBe('+989123456789'))
  it.each(['', '0912345678', '091234567890', '02112345678', '+449123456789', '0912345678a', '09123456789;x', "09123456789' OR 1=1", '+98+989123456789'])('%s is refused', (v) => expect(normalisePhone(v)).toBeNull())
  it('is masked', () => expect(maskPhone('+989123456789')).toBe('+98912***6789'))
})

describe('TOTP', () => {
  const secret = Buffer.from('12345678901234567890') // RFC 6238, appendix B
  it.each([[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']])('vector at %i s', (t, code) => expect(totpAt(secret, Math.floor(t / 30), 8)).toBe(code))
  it('accepts one step of clock difference and no more', () => {
    const now = 1_700_000_000_000, step = Math.floor(now / 30_000)
    for (const d of [-1, 0, 1]) expect(matchTotp(secret, totpAt(secret, step + d), now)).toBe(step + d)
    for (const d of [-2, 2]) expect(matchTotp(secret, totpAt(secret, step + d), now)).toBeNull()
  })
  it('base32 follows RFC 4648', () => expect(['f', 'fo', 'foo', 'foob', 'fooba', 'foobar'].map((s) => base32(Buffer.from(s)))).toEqual(['MY', 'MZXQ', 'MZXW6', 'MZXW6YQ', 'MZXW6YTB', 'MZXW6YTBOI']))
  it('recovery codes are ten different ones', () => { const c = newRecoveryCodes(); expect(new Set(c).size).toBe(10); for (const x of c) expect(x).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}$/) })
})

describe('passwords', () => {
  it('are stored as Argon2id with a salt, and verified', async () => {
    const [a, b] = await Promise.all([hashPassword('violet-harbour-lantern'), hashPassword('violet-harbour-lantern')])
    expect(a).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/)
    expect(a).not.toBe(b)
    expect(await verifyPassword(a, 'violet-harbour-lantern')).toEqual({ ok: true, outdated: false })
    expect((await verifyPassword(a, 'violet-harbour-lanterN')).ok).toBe(false)
    expect((await verifyPassword('garbage', 'x')).ok).toBe(false)
  })
  it('an old, weaker hash still works and is marked for renewal', async () => {
    const nonce = Buffer.alloc(16, 7), h = argon2Sync('argon2id', { message: 'violet-harbour-lantern', nonce, memory: 8192, passes: 1, parallelism: 1, tagLength: 32 })
    const enc = `$argon2id$v=19$m=8192,t=1,p=1$${nonce.toString('base64').replace(/=+$/, '')}$${h.toString('base64').replace(/=+$/, '')}`
    expect(await verifyPassword(enc, 'violet-harbour-lantern')).toEqual({ ok: true, outdated: true })
  })
  it('a flood is refused instead of using up the memory', async () => {
    const r = await Promise.allSettled(Array.from({ length: 60 }, () => hashPassword('violet-harbour-lantern')))
    expect(r.filter((x) => x.status === 'rejected' && x.reason instanceof PasswordBusyError)).toHaveLength(18)
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(42)
  }, 60_000)
  it('a failed preparation of the stand-in hash is not remembered', async () => {
    vi.resetModules()
    const m = await import('../../src/auth/password.js'), flood = Promise.allSettled(Array.from({ length: 42 }, () => m.hashPassword('violet-harbour-lantern')))
    await expect(m.dummyHash()).rejects.toThrow(/too many/)
    await flood
    expect(await m.dummyHash()).toMatch(/^\$argon2id\$/)
  }, 60_000)
  it.each([['short', 'TOO_SHORT'], ['x'.repeat(200), 'TOO_LONG'], ['aaaaaaaaaaaaaa', 'TOO_COMMON'], ['abcabcabcabcabc', 'TOO_COMMON'], ['1234567890123', 'TOO_COMMON'], ['zxcvbnmzxcvbnm', 'TOO_COMMON'], ['ZXCVBNMzxcvbnm', 'TOO_COMMON'], ['fesgheli12345', 'TOO_PERSONAL'], ['maryam-1234', 'TOO_SHORT'], ['maryam-karimi-1', 'TOO_PERSONAL'], ['گلدان‌آبی‌روی‌میز', null], ['violet-harbour-lantern', null]])('%s: %s', (p, want) => expect(passwordProblem(p, ['maryam@shop.test', 'Maryam Karimi'])).toBe(want))
})

describe('tokens and encryption', () => {
  const key = '0123456789abcdef'.repeat(4)
  it('tokens are 256 random bits', () => { const t = Array.from({ length: 1000 }, newToken); expect(new Set(t).size).toBe(1000); expect(Buffer.from(t[0]!, 'base64url')).toHaveLength(32) })
  it('the label separates uses, and parts cannot be shifted', () => { expect(mac('s', 'a', 'x')).not.toBe(mac('s', 'b', 'x')); expect(mac('s', 'a', 'x', 'yz')).not.toBe(mac('s', 'a', 'xy', 'z')) })
  it('comparison', () => { expect(safeEqual('ab', 'ab')).toBe(true); expect(safeEqual('ab', 'ac')).toBe(false); expect(safeEqual('ab', 'abc')).toBe(false) })
  it('encryption is bound to its owner and notices changes', () => {
    const sealed = encrypt(key, 'staff-1', Buffer.from('secret'))
    expect(decrypt(key, 'staff-1', sealed).toString()).toBe('secret')
    expect(() => decrypt(key, 'staff-2', sealed)).toThrow()
    expect(() => decrypt('fedcba9876543210'.repeat(4), 'staff-1', sealed)).toThrow()
    for (const i of [0, 5, 20, sealed.length - 1]) { const bad = Uint8Array.from(sealed); bad[i]! ^= 1; expect(() => decrypt(key, 'staff-1', bad)).toThrow() }
  })
})

describe('session rules', () => {
  const now = 1_800_000_000_000, at = (ms: number) => new Date(now + ms)
  const s = (o = {}) => ({ lastSeenAt: at(-1000), expiresAt: at(1000), revokedAt: null, revokedReason: null, ...o })
  it.each([
    ['fresh', s(), false, 'ACTIVE'], ['at its end', s({ expiresAt: at(0) }), false, 'EXPIRED'], ['idle', s({ lastSeenAt: at(-STAFF_LIMITS.idleMs) }), false, 'EXPIRED'],
    ['just before idle', s({ lastSeenAt: at(-STAFF_LIMITS.idleMs + 1) }), false, 'ACTIVE'], ['signed out', s({ revokedAt: at(-1), revokedReason: 'LOGOUT' }), false, 'REVOKED'],
    ['just rotated, read', s({ revokedAt: at(-9_999), revokedReason: 'ROTATED' }), false, 'ACTIVE'], ['just rotated, write', s({ revokedAt: at(-1), revokedReason: 'ROTATED' }), true, 'REUSED'],
    ['rotated earlier', s({ revokedAt: at(-10_000), revokedReason: 'ROTATED' }), false, 'REUSED'],
    ['rotated, idle for hours', s({ lastSeenAt: at(-9e6), expiresAt: at(-1), revokedAt: at(-9e6), revokedReason: 'ROTATED' }), false, 'REUSED'],
  ])('%s', (_n, row, changes, want) => expect(sessionState(row as never, STAFF_LIMITS, now, changes)).toBe(want))
  it('staff limits are stricter', () => { expect(STAFF_LIMITS.absoluteMs).toBeLessThan(CUSTOMER_LIMITS.absoluteMs); expect(STAFF_LIMITS.max).toBeLessThan(CUSTOMER_LIMITS.max) })
})

describe('role defaults', () => {
  it('use known permissions only and never the owner-only ones', () => { for (const [role, list] of Object.entries(DEFAULT_ROLES)) for (const p of list) { expect(isPermission(p), `${role} ${p}`).toBe(true); expect(OWNER_ONLY.has(p), `${role} ${p}`).toBe(false) } })
  it('the auditor can only look', () => expect(DEFAULT_ROLES['auditor']!.every((p) => p.endsWith('.read'))).toBe(true))
  it('a prototype name is not a permission', () => { expect(isPermission('constructor')).toBe(false); expect(ALL_PERMISSIONS.length).toBeGreaterThan(30) })
})

describe('mark of a known browser', () => {
  const S = 's'.repeat(43), mark = knownBrowser(S, 'admin', 'a@x.test', '1', 1_800_000_000_000), day = 86_400_000
  const ok = (v: string | undefined, account = 'a@x.test', stamp = '1', area: 'admin' | 'shop' = 'admin', after = day) => knownBrowserId(v, S, area, account, stamp, 1_800_000_000_000 + after) !== null
  it('works for its account, area, password and 180 days only', () => {
    expect([ok(mark), ok(mark, 'b@x.test'), ok(mark, 'a@x.test', '2'), ok(mark, 'a@x.test', '1', 'shop'), ok(mark, 'a@x.test', '1', 'admin', 181 * day)]).toEqual([true, false, false, false, false])
  })
  it('a changed date, a changed id or nonsense is refused', () => {
    const [, id, sum] = mark.split('.')
    for (const v of [undefined, '', '..', `1800000000001.${id}.${sum}`, `1800000000000.${'A'.repeat(43)}.${sum}`, `${id}.${sum}`]) expect(ok(v)).toBe(false)
  })
  it('every browser gets its own', () => expect(knownBrowser(S, 'admin', 'a@x.test')).not.toBe(knownBrowser(S, 'admin', 'a@x.test')))
})
