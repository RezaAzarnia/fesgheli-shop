import { Inject, Injectable, Logger } from '@nestjs/common'
import { randomInt } from 'node:crypto'
import type { RequestInfo } from '../access/access.js'
import { AuditService, type SecurityEntry } from '../audit/audit.service.js'
import { AppError } from '../common/problem.js'
import { ENV, type Env } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { RedisService } from '../infra/redis.service.js'
import { ipNetwork, ipSubject } from '../rate-limit/rate-limiter.js'
import { SmsService } from '../sms/sms.js'
import { checkWork, newPuzzle, PUZZLE_MS } from './proof.js'
import { mac, newToken } from '../common/tokens.js'

const HOUR = 3_600_000, DAY = 24 * HOUR
export const OTP = { ttlMs: 120_000, gapMs: 60_000, perHour: 5, perDay: 10, perPairHour: 4, perPairDay: 7, perIpHour: 60, perNetworkHour: 240, attempts: 5 }
/** This part of the daily messages is kept for browsers that signed in before, so an attack cannot stop everyone. */
const RESERVED = 0.2

/**
 * The budget for strangers. A message whose code comes back was wanted; one that stays unconfirmed may be abuse.
 * Only unconfirmed ones count per hour, so a busy day does not look like an attack. An hour gets an eighth of the day: an attack that
 * fills every hour still ends the day for new customers after the seventh one (docs/THREAT_MODEL.md, section 5).
 */
export function budget(dailyLimit: number) {
  const day = Math.ceil(dailyLimit * (1 - RESERVED)), hour = Math.max(20, Math.ceil(day / 8)), first = Math.max(20, Math.ceil(hour / 10))
  return { day, hour, steps: [first, Math.max(first, Math.ceil(hour / 4)), Math.max(first, Math.ceil(hour / 2))] }
}
/** Unconfirmed messages for one address before its next request needs a puzzle, a harder one, the hardest one. */
const IP_STEPS = [5, 15, 30]
/**
 * At the last step of the shop an address (or IPv6 /48, twice as many) with so many unconfirmed messages waits: what is left is for others.
 * Many customers of a mobile operator share one address, so this is high, and one IPv4 address alone cannot bring the shop to
 * that step, as long as SMS_DAILY_LIMIT is above 1,200.
 */
const IP_UNDER_ATTACK = 15
/** So many more codes a day for a number, only for an address that has not asked for it yet: strangers cannot use up the owner's last chance. */
const LAST_CHANCE = 3

/**
 * Checks every limit and stores the code in one step, so parallel requests cannot pass together. A refused request counts nothing.
 * KEYS: gap, then the counters hour, day, hour and day of this number from this address, address, network, unconfirmed, shop; then code, puzzle.
 * ARGV: 1 known browser, 2-9 limits, 10-17 windows of the counters, 18 gap, 19 digest, 20 life of the code,
 *       21 counters to give back when the code is used, 22 work done, 23 bits of the easiest puzzle, 24-26 steps of the shop, 27-29 steps of the address, 30 life of a used puzzle,
 *       31 more codes for a new address, 32 unconfirmed messages of an address under attack, 33 bits forgiven.
 * Returns status, wait or bits, messages today or step of the shop. Status 2-9 names the counter that is full, 10 asks for a puzzle.
 */
const RESERVE = `
local known = ARGV[1] == '1'
if redis.call('EXISTS', KEYS[1]) == 1 then return {1, redis.call('PTTL', KEYS[1]), 0} end
local n = {}
for i = 2, 9 do
  n[i] = tonumber(redis.call('GET', KEYS[i]) or '0')
end
for i = 2, 9 do
  local most = tonumber(ARGV[i])
  if i <= 3 and n[5] == 0 and not known then most = most + tonumber(ARGV[31]) end
  if n[i] >= most and not (known and i == 8) then return {i, redis.call('PTTL', KEYS[i]), 0} end
end
if not known then
  local shop, address, number, most = 0, 0, 0, tonumber(ARGV[32])
  for s = 1, 3 do
    if n[8] >= tonumber(ARGV[23 + s]) then shop = s end
    if n[6] >= tonumber(ARGV[26 + s]) then address = s end
  end
  if shop == 2 and n[6] >= tonumber(ARGV[27]) then address = 3 end
  if shop == 3 then
    if n[6] >= most then return {6, redis.call('PTTL', KEYS[6]), 0} end
    if n[7] >= 2 * most then return {7, redis.call('PTTL', KEYS[7]), 0} end
  end
  local others = n[3] - n[5]
  if others >= 6 then number = 2 elseif others >= 3 then number = 1 end
  local step = math.max(shop, address, number)
  if step > 0 then
    local need, done = tonumber(ARGV[23]) + 2 * (step - 1), tonumber(ARGV[22])
    if redis.call('EXISTS', KEYS[11]) == 1 then done = 0 end
    if done == 0 or done + tonumber(ARGV[33]) < need then return {10, need, shop} end
  end
end
for i = 2, 9 do
  if not (known and i == 8) then
    n[i] = redis.call('INCR', KEYS[i])
    if n[i] == 1 then redis.call('PEXPIRE', KEYS[i], ARGV[i + 8]) end
  end
end
redis.call('SET', KEYS[1], '1', 'PX', ARGV[18])
redis.call('HSET', KEYS[10], 'h', ARGV[19], 'n', '0', 'w', ARGV[21])
redis.call('PEXPIRE', KEYS[10], ARGV[20])
if ARGV[22] ~= '0' then redis.call('SET', KEYS[11], '1', 'PX', ARGV[30]) end
return {0, 0, n[9]}`

/** Compares, counts and consumes in one step: a code works once, even for two requests at the same moment. */
const VERIFY = `
local h = redis.call('HGET', KEYS[1], 'h')
if not h then return {0, ''} end
if h == ARGV[1] then
  local counted = redis.call('HGET', KEYS[1], 'w')
  redis.call('DEL', KEYS[1])
  return {1, counted}
end
if redis.call('HINCRBY', KEYS[1], 'n', 1) >= tonumber(ARGV[2]) then
  redis.call('DEL', KEYS[1])
  return {2, ''}
end
return {0, ''}`

/** Takes one message back out of counters. A counter that ended in the meantime is not started again. */
const GIVE_BACK = `
for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') > 0 then redis.call('DECR', KEYS[i]) end
end
return 1`

/** For a request whose answer came too late, or that did not reach the provider: takes everything back. If the connection to Redis is gone too, the counts stay. */
const UNDO = `
if redis.call('DEL', KEYS[1]) == 0 then return 0 end
redis.call('DEL', KEYS[2])
for i = 3, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') > 0 then redis.call('DECR', KEYS[i]) end
end
return 1`

export const unavailable = () => new AppError(503, 'UNAVAILABLE', 'Temporarily unavailable')
export const tooMany = (ms: number) => new AppError(429, 'RATE_LIMITED', 'Too many requests', undefined, Math.max(1, Math.ceil(ms / 1000)))
const noSms = (ms?: number) => new AppError(503, 'SMS_UNAVAILABLE', 'Messages cannot be sent now', undefined, ms && ms > 0 ? Math.ceil(ms / 1000) : undefined)
const SHOP = 'otp:shop', OPEN = 'otp:open'

@Injectable()
export class OtpService {
  private readonly log = new Logger('Otp')
  constructor(private readonly redis: RedisService, private readonly sms: SmsService, private readonly audit: AuditService, private readonly db: PrismaService, @Inject(ENV) private readonly env: Env) {}

  /**
   * Never looks at the customer table: the answer cannot show whether a number has an account.
   * The code belongs to the returned challenge. Someone else who types wrong codes for this number, or asks for new ones, does not touch it.
   */
  async request(phone: string, known: boolean, info: RequestInfo, proof: { puzzle?: string | undefined; solution?: string | undefined } = {}): Promise<string> {
    // The provider is in trouble: say so at once, and do not use up anybody's limits.
    const pause = this.sms.pausedMs()
    if (pause > 0) {
      await this.reportOnce('provider', HOUR, info, { kind: 'sms_provider_down', severity: 'CRITICAL' })
      throw noSms(pause)
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0'), challenge = newToken()
    const own = known ? ':known' : '' // strangers on the same address or network do not use up the counts of a known browser
    const ip = info.ip ?? undefined, who = ipSubject(ip), limit = this.env.SMS_DAILY_LIMIT, share = budget(limit)
    const p = `${this.phoneKey(phone)}${own}`, pair = `${this.phoneKey(phone)}:${who}${own}`
    const codeKey = this.codeKey(phone, challenge), gapKey = `otp:gap:${p}`
    const work = checkWork(this.env.AUTH_SECRET, phone, proof.puzzle, proof.solution)
    const ofAddress = [`otp:ip:${who}${own}`, `otp:net:${ipNetwork(ip)}${own}`], ofNumber = [`otp:hour:${p}`, `otp:day:${p}`, `otp:pairhour:${pair}`, `otp:pairday:${pair}`]
    const spent = known ? ofAddress : [...ofAddress, OPEN]
    const undo = [codeKey, gapKey, ...ofNumber, SHOP, ...spent]
    const undoAll = () => this.redis.client.eval(UNDO, undo.length, ...undo).catch(this.notGivenBack)
    const [status, wait, n] = (await this.call(RESERVE,
      [gapKey, ...ofNumber, ...ofAddress, OPEN, SHOP, codeKey, `otp:puzzle:${work?.id ?? 'none'}`],
      [known ? 1 : 0, OTP.perHour, OTP.perDay, OTP.perPairHour, OTP.perPairDay, OTP.perIpHour, OTP.perNetworkHour, share.hour, known ? limit : share.day,
        HOUR, DAY, HOUR, DAY, HOUR, HOUR, HOUR, DAY, OTP.gapMs, this.digest(phone, challenge, code), OTP.ttlMs, spent.join(' '),
        work?.bits ?? 0, this.env.OTP_PUZZLE_BITS, ...share.steps, ...IP_STEPS, PUZZLE_MS, LAST_CHANCE, IP_UNDER_ATTACK, work?.fresh ? 2 : 0],
      () => void undoAll())) as [number, number, number]
    if (status === 9) {
      await this.reportOnce(known ? 'full' : 'reserve', HOUR, info, { kind: 'sms_daily_limit', severity: 'CRITICAL', details: { limit, knownBrowsersOnly: !known } })
      throw noSms(wait)
    }
    if (status === 8) {
      await this.reportOnce('hour', HOUR, info, { kind: 'sms_hourly_limit', severity: 'CRITICAL', details: { unconfirmed: share.hour } })
      throw noSms(wait)
    }
    if (status === 10) {
      if (n > 0) await this.reportOnce('abuse', HOUR, info, { kind: 'sms_abuse_suspected', severity: 'WARNING', details: { step: n, hourlyLimit: share.hour } })
      throw new AppError(428, 'PUZZLE_REQUIRED', 'Solve the puzzle and send the request again', undefined, undefined, { puzzle: newPuzzle(this.env.AUTH_SECRET, phone, wait), bits: wait })
    }
    if (status === 3 && !known) await this.reportOnce(`number:${this.phoneKey(phone)}`, DAY, info, { kind: 'otp_number_used_up', severity: 'WARNING', details: { phoneRef: this.phoneKey(phone).slice(0, 12) } })
    if (status !== 0) throw tooMany(wait)
    // Sent now, not as a job: the code would otherwise have to be stored readable in the queue.
    const sent = await this.sms.sendOtp(phone, code, info.requestId)
    if (n >= Math.ceil(limit / 2)) await this.reportOnce('half', await this.redis.client.pttl(SHOP).catch(() => HOUR), info, { kind: 'sms_half_of_daily_limit', severity: 'WARNING', details: { limit } })
    if (sent === 'NOT_TRIED') { await undoAll(); throw noSms(this.sms.pausedMs()) }
    if (sent !== 'FAILED') return challenge // UNKNOWN may have arrived, so the code stays valid
    await this.redis.client.del(gapKey, codeKey).catch(this.notGivenBack) // the counts of the number and the address stay
    await this.giveBack(known ? [SHOP] : [SHOP, OPEN]) // nothing was sent, so nothing was spent
    throw noSms()
  }

  /** Wrong, expired, used, locked and foreign all look the same to the caller. */
  async consume(phone: string, challenge: string, code: string, info: RequestInfo): Promise<boolean> {
    const [r, counted] = (await this.call(VERIFY, [this.codeKey(phone, challenge)], [this.digest(phone, challenge, code), OTP.attempts])) as [number, string]
    if (r === 2) await this.audit.security(this.db, info, { kind: 'otp_attempts_exceeded', severity: 'WARNING', details: { phoneRef: this.phoneKey(phone).slice(0, 12) } })
    if (r === 1 && counted) await this.giveBack(counted.split(' ')) // confirmed: a real customer, not a sign of abuse
    return r === 1
  }

  /** The counters then stay stricter than needed until they end: an hour, for the shop a day. The customer is not told, the operator is. */
  private readonly notGivenBack = (err: unknown) => this.log.warn({ err }, 'counters of a message may not have been given back')

  private async giveBack(keys: string[]) {
    await this.redis.client.eval(GIVE_BACK, keys.length, ...keys).catch(this.notGivenBack)
  }

  /** Once per period. A failure never stops the customer; the next request tries again. */
  private async reportOnce(what: string, periodMs: number, info: RequestInfo, e: SecurityEntry) {
    const key = `otp:reported:${what}`
    const alert = () => this.log[e.severity === 'CRITICAL' ? 'error' : 'warn']({ kind: e.kind, ...e.details }, 'security alert') // monitoring watches this line
    try {
      if ((await this.redis.client.set(key, '1', 'PX', Math.max(1_000, periodMs), 'NX')) !== 'OK') return
      alert()
      await this.audit.security(this.db, info, e)
    } catch {
      this.log.error(`security event not written: ${e.kind}`)
      await this.redis.client.del(key).catch(() => undefined)
    }
  }

  /** Numbers are not written to Redis in readable form. */
  private phoneKey(phone: string) { return mac(this.env.AUTH_SECRET, 'otp-phone', phone) }
  private codeKey(phone: string, challenge: string) { return `otp:code:${mac(this.env.AUTH_SECRET, 'otp-challenge', phone, challenge)}` }
  private digest(phone: string, challenge: string, code: string) { return mac(this.env.AUTH_SECRET, 'otp-code', phone, challenge, code) }
  private async call(script: string, keys: string[], args: (string | number)[], onLost: () => void = () => undefined): Promise<unknown> {
    try { return await this.redis.client.eval(script, keys.length, ...keys, ...args) } catch { onLost(); throw unavailable() }
  }
}
