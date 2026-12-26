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
import { mac, newToken } from './tokens.js'

const HOUR = 3_600_000, DAY = 24 * HOUR
export const OTP = { ttlMs: 120_000, gapMs: 60_000, perHour: 5, perDay: 10, perIpHour: 60, perNetworkHour: 240, attempts: 5 }
/** This part of the daily messages is kept for browsers that signed in before, so an attack cannot stop everyone. */
const RESERVED = 0.2

/**
 * Checks every limit and stores the code in one step, so parallel requests cannot pass together.
 * KEYS: gap, hour, day, ip, network, shop, code. A refused request counts nothing. Returns status, wait, messages today.
 */
const RESERVE = `
if redis.call('EXISTS', KEYS[1]) == 1 then return {1, redis.call('PTTL', KEYS[1]), 0} end
for i = 2, 6 do
  if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[i]) then return {i, redis.call('PTTL', KEYS[i]), 0} end
end
local total = 0
for i = 2, 6 do
  total = redis.call('INCR', KEYS[i])
  if total == 1 then redis.call('PEXPIRE', KEYS[i], ARGV[i + 5]) end
end
redis.call('SET', KEYS[1], '1', 'PX', ARGV[1])
redis.call('HSET', KEYS[7], 'h', ARGV[12], 'n', '0')
redis.call('PEXPIRE', KEYS[7], ARGV[13])
return {0, 0, total}`

/** Compares, counts and consumes in one step: a code works once, even for two requests at the same moment. */
const VERIFY = `
local h = redis.call('HGET', KEYS[1], 'h')
if not h then return 0 end
if h == ARGV[1] then
  redis.call('DEL', KEYS[1])
  return 1
end
if redis.call('HINCRBY', KEYS[1], 'n', 1) >= tonumber(ARGV[2]) then
  redis.call('DEL', KEYS[1])
  return 2
end
return 0`

export const unavailable = () => new AppError(503, 'UNAVAILABLE', 'Temporarily unavailable')
export const tooMany = (ms: number) => new AppError(429, 'RATE_LIMITED', 'Too many requests', undefined, Math.max(1, Math.ceil(ms / 1000)))

@Injectable()
export class OtpService {
  private readonly log = new Logger('Otp')
  constructor(private readonly redis: RedisService, private readonly sms: SmsService, private readonly audit: AuditService, private readonly db: PrismaService, @Inject(ENV) private readonly env: Env) {}

  /**
   * Never looks at the customer table: the answer cannot show whether a number has an account.
   * The code belongs to the returned challenge. Someone else who types wrong codes for this number, or asks for new ones, does not touch it.
   */
  async request(phone: string, known: boolean, info: RequestInfo): Promise<string> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0'), challenge = newToken()
    const own = known ? ':known' : '' // strangers on the same address or network do not use up the counts of a known browser
    const p = `${this.phoneKey(phone)}${own}`, ip = info.ip ?? undefined, limit = this.env.SMS_DAILY_LIMIT
    const codeKey = this.codeKey(phone, challenge), gapKey = `otp:gap:${p}`
    const [status, wait, today] = (await this.call(RESERVE, [gapKey, `otp:hour:${p}`, `otp:day:${p}`, `otp:ip:${ipSubject(ip)}${own}`, `otp:net:${ipNetwork(ip)}${own}`, 'otp:shop', codeKey],
      [OTP.gapMs, OTP.perHour, OTP.perDay, OTP.perIpHour, OTP.perNetworkHour, known ? limit : Math.ceil(limit * (1 - RESERVED)), HOUR, DAY, HOUR, HOUR, DAY, this.digest(phone, challenge, code), OTP.ttlMs])) as [number, number, number]
    if (status === 6) {
      await this.reportOnce(known ? 'full' : 'reserve', HOUR, info, { kind: 'sms_daily_limit', severity: 'CRITICAL', details: { limit, knownBrowsersOnly: !known } })
      throw new AppError(503, 'SMS_UNAVAILABLE', 'Messages cannot be sent now')
    }
    if (status !== 0) throw tooMany(wait)
    // Sent now, not as a job: the code would otherwise have to be stored readable in the queue.
    const sent = await this.sms.sendOtp(phone, code, info.requestId)
    if (today >= Math.ceil(limit / 2)) await this.reportOnce('half', await this.redis.client.pttl('otp:shop').catch(() => HOUR), info, { kind: 'sms_half_of_daily_limit', severity: 'WARNING', details: { limit } })
    if (sent !== 'FAILED') return challenge // UNKNOWN may have arrived, so the code stays valid
    await this.redis.client.del(gapKey, codeKey).catch(() => undefined) // the hourly and daily counts stay
    throw new AppError(503, 'SMS_UNAVAILABLE', 'Messages cannot be sent now')
  }

  /** Wrong, expired, used, locked and foreign all look the same to the caller. */
  async consume(phone: string, challenge: string, code: string, info: RequestInfo): Promise<boolean> {
    const r = (await this.call(VERIFY, [this.codeKey(phone, challenge)], [this.digest(phone, challenge, code), OTP.attempts])) as number
    if (r === 2) await this.audit.security(this.db, info, { kind: 'otp_attempts_exceeded', severity: 'WARNING', details: { phoneRef: this.phoneKey(phone).slice(0, 12) } })
    return r === 1
  }

  /** Once per period. A failure never stops the customer; the next request tries again. */
  private async reportOnce(what: string, periodMs: number, info: RequestInfo, e: SecurityEntry) {
    const key = `otp:reported:${what}`
    try {
      if ((await this.redis.client.set(key, '1', 'PX', Math.max(1_000, periodMs), 'NX')) !== 'OK') return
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
  private async call(script: string, keys: string[], args: (string | number)[]): Promise<unknown> {
    try { return await this.redis.client.eval(script, keys.length, ...keys, ...args) } catch { throw unavailable() }
  }
}
