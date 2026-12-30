import type { NestExpressApplication } from '@nestjs/platform-express'
import { randomInt, randomUUID } from 'node:crypto'
import request from 'supertest'
import type { AppOptions } from '../../src/app.module.js'
import { totpAt, totpStep } from '../../src/auth/totp.js'
import { normalisePhone } from '../../src/auth/phone.js'
import { zeroBits } from '../../src/auth/proof.js'
import { decrypt, mac, newToken } from '../../src/common/tokens.js'
import { ENV, type Env } from '../../src/config/env.js'
import { PrismaService } from '../../src/infra/prisma.service.js'
import { RedisService } from '../../src/infra/redis.service.js'
import type { SandboxSms } from '../../src/sms/providers.js'
import { SMS_PROVIDER } from '../../src/sms/sms.js'
import { StaffAdmin } from '../../src/staff/staff-admin.js'
import { asMigrator, startApp } from './app.js'

export const SHOP = 'http://localhost:3102', ADMIN = 'http://localhost:3101'
export const PASSWORD = 'violet-harbour-lantern-52'
/** Never the same number twice in one process: among 240 random ones two are equal once in 350 runs, and the second gets a 429. */
let lastPhone = randomInt(0, 10_000_000)
export const newPhone = () => { lastPhone = (lastPhone + 1) % 10_000_000; return `0912${String(lastPhone).padStart(7, '0')}` }
export const newIp = () => `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`

/** The newest request per number, so that a test can answer from another browser. */
const challenges = new Map<string, string>()
export const challengeOf = (phone: string) => challenges.get(normalisePhone(phone) ?? '') ?? newToken()

/** What the page in the browser does with a puzzle. */
export function solve(puzzle: string, bits: number): string { for (let n = 0; ; n++) if (zeroBits(puzzle, String(n)) >= bits) return String(n) }

type Method = 'get' | 'post' | 'put' | 'delete'
/** A browser: keeps its cookie, sends Origin, and sends the CSRF token it was given. */
export class Client {
  /** The session cookie. */
  cookie = ''
  /** "Known browser" and "setup" cookies. */
  extras = new Map<string, string>()
  csrf = ''
  /** Pages repeat "setup/info" once when they are asked to. */
  repeatSetup = true
  /** Pages solve a puzzle when they are asked to, and send the request once more. */
  solves = true
  /** Puzzles this browser has solved. */
  solved = 0
  constructor(readonly url: string, readonly area: 'shop' | 'admin', public ip = newIp()) {}
  async send(method: Method, path: string, body?: object, headers: Record<string, string> = {}): Promise<request.Response> {
    let r = request(this.url)[method](`/api/v1${path}`).set({ 'X-Forwarded-For': this.ip, 'User-Agent': 'test-browser' })
    if (path === '/auth/otp/verify' && body && !('challenge' in body)) body = { challenge: challengeOf(String((body as { phone?: unknown }).phone)), ...body }
    const jar = [this.cookie, ...this.extras.values()].filter(Boolean)
    if (jar.length) r = r.set('Cookie', jar.join('; '))
    if (method !== 'get') r = r.set({ Origin: this.area === 'shop' ? SHOP : ADMIN, ...(this.csrf ? { 'X-CSRF-Token': this.csrf } : {}) })
    if (method === 'get' && path.startsWith('/admin/excel/')) r = r.responseType('blob') // a file, not text
    const res = await r.set(headers).send(body)
    for (const line of (res.headers['set-cookie'] as unknown as string[] | undefined) ?? []) {
      const pair = line.split(';')[0]!, name = pair.split('=')[0]!
      if (/fsid|fadm/.test(name)) this.cookie = pair.endsWith('=') ? '' : pair; else this.extras.set(name, pair)
    }
    if (res.body?.code === 'SETUP_RETRY' && this.repeatSetup) return this.send(method, path, body, headers)
    if (res.body?.code === 'PUZZLE_REQUIRED' && this.solves && !(body && 'puzzle' in body)) { this.solved++; return this.send(method, path, { ...body, puzzle: res.body.puzzle, solution: solve(res.body.puzzle, res.body.bits) }, headers) }
    if (res.body?.challenge) challenges.set(normalisePhone(String((body as { phone: string }).phone))!, res.body.challenge)
    if (res.body?.csrfToken) this.csrf = res.body.csrfToken
    return res
  }
  get = (p: string, h?: Record<string, string>) => this.send('get', p, undefined, h)
  post = (p: string, b: object = {}, h?: Record<string, string>) => this.send('post', p, b, h)
  put = (p: string, b: object = {}, h?: Record<string, string>) => this.send('put', p, b, h)
  del = (p: string, h?: Record<string, string>) => this.send('delete', p, undefined, h)
  copy() { const c = new Client(this.url, this.area, this.ip); c.cookie = this.cookie; c.csrf = this.csrf; c.extras = new Map(this.extras); return c }
}

export interface Person { id: string; email: string; client: Client; recovery: string[] }

export class World {
  constructor(readonly app: NestExpressApplication, readonly url: string) {}
  static async start(over: Record<string, string> = {}, options: AppOptions = {}) {
    // One trusted proxy, so that each test client can have its own address.
    const { app, url } = await startApp({ CORS_ORIGINS: SHOP, ADMIN_ORIGINS: ADMIN, TRUST_PROXY_HOPS: '1', SMS_PROVIDER: 'sandbox', PAYMENT_PROVIDER: 'sandbox', OTP_PUZZLE_BITS: '4', ...over }, options)
    return new World(app, url)
  }
  get db() { return this.app.get(PrismaService) }
  get inbox() { return this.app.get<SandboxSms>(SMS_PROVIDER).inbox }
  codeFor = (phone: string) => this.inbox.filter((m) => m.phone === `+98${phone.slice(1)}`).at(-1)!.code
  shop = () => new Client(this.url, 'shop')
  admin = () => new Client(this.url, 'admin')

  async customer(phone = newPhone(), client = this.shop()) {
    await client.post('/auth/otp/request', { phone })
    const r = await client.post('/auth/otp/verify', { phone, code: this.codeFor(phone) })
    if (r.status !== 200) throw new Error(`sign-in failed: ${r.text}`)
    return { phone, client, id: r.body.customer.id as string }
  }

  /** Signs the row of a staff member in, using the real routes from end to end. "phone": with the second factor turned on. */
  async staff(role: string, o: { phone?: boolean } = {}): Promise<Person> {
    const email = `${role}-${randomUUID().slice(0, 8)}@fesgheli.test`
    const { setupToken: token, staff } = await this.db.$transaction((tx) => this.app.get(StaffAdmin).insertInvited(tx, null, { email, fullName: 'Test Person', role }, { requestId: 'test', ip: null, userAgent: null }))
    const client = this.admin()
    await client.post('/admin/auth/setup/info', { token })
    const done = await client.post('/admin/auth/setup/finish', { token, password: PASSWORD })
    if (done.status !== 204) throw new Error(`setup failed: ${done.text}`)
    const p = { id: staff.id, email, client, recovery: [] as string[] }
    await this.login(p, client)
    if (o.phone) p.recovery = await this.addPhone(p)
    return p
  }
  async addPhone(p: Person): Promise<string[]> {
    const begun = await p.client.post('/admin/auth/second-factor'); if (begun.status !== 200) throw new Error(`second factor not begun: ${begun.text}`)
    const on = await p.client.post('/admin/auth/second-factor/enable', { code: await this.totp(p.id) }); if (on.status !== 200) throw new Error(`second factor not enabled: ${on.text}`)
    return on.body.recoveryCodes
  }
  async login(p: Pick<Person, 'id' | 'email'>, client: Client, password = PASSWORD) {
    const one = await client.post('/admin/auth/login', { email: p.email, password })
    if (one.status !== 200) throw new Error(`login failed: ${one.text}`)
    if (!one.body.ticket) return
    const two = await client.post('/admin/auth/mfa', { ticket: one.body.ticket, code: await this.freshTotp(p.id) })
    if (two.status !== 200) throw new Error(`second step failed: ${two.text}`)
  }
  async totp(staffId: string, shift = 0) {
    const s = await this.db.staffUser.findUniqueOrThrow({ where: { id: staffId } })
    return totpAt(decrypt(process.env.DATA_ENCRYPTION_KEY!, staffId, s.totpSecretEnc!), totpStep(Date.now()) + shift)
  }
  /** Tests cannot wait 30 s for the next code, so the database forgets the last one. Replay has its own test. */
  async freshTotp(staffId: string) {
    await asMigrator((c) => c.query('UPDATE staff_users SET totp_last_step=0 WHERE id=$1', [staffId]))
    return this.totp(staffId)
  }
}
/** Moves a moment of a session into the past. */
export const age = (table: 'customer_sessions' | 'staff_sessions', column: string, owner: string, interval: string) =>
  asMigrator((c) => c.query(`UPDATE ${table} SET ${column} = now() - $2::interval ${column === 'expires_at' ? `, created_at = now() - $2::interval - interval '1 hour'` : ''} WHERE ${table === 'staff_sessions' ? 'staff_id' : 'customer_id'}=$1`, [owner, interval]))

/** Lets one number ask again without waiting a minute ('hour': as if its hour were over), for new and known browsers.
    By its exact name: a search reads the counters of all of the day's earlier runs too, up to half a second each time, and tests call this dozens of times. */
export const forgetGap = (w: World, phone: string, what: 'gap' | 'hour' = 'gap') => {
  const key = `otp:${what}:${mac(w.app.get<Env>(ENV).AUTH_SECRET, 'otp-phone', normalisePhone(phone)!)}`
  return w.app.get(RedisService).client.del(key, `${key}:known`)
}
