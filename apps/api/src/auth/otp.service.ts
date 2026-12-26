import { Inject, Injectable } from '@nestjs/common'
import { randomInt } from 'node:crypto'
import type { RequestInfo } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { AppError } from '../common/problem.js'
import { ENV, type Env } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { RedisService } from '../infra/redis.service.js'
import { ipSubject } from '../rate-limit/rate-limiter.js'
import { SmsService } from '../sms/sms.js'
import { mac } from './tokens.js'

const HOUR = 3_600_000, DAY = 24 * HOUR
export const OTP = { ttlMs: 120_000, gapMs: 60_000, perHour: 5, perDay: 10, perIpHour: 60, attempts: 5 }

/**
 * Checks every limit and stores the code in one step, so parallel requests cannot pass together.
 * KEYS: gap, hour, day, ip, shop, code. A refused request counts nothing and does not touch the current code.
 */
const RESERVE = `
if redis.call('EXISTS', KEYS[1]) == 1 then return {1, redis.call('PTTL', KEYS[1])} end
for i = 2, 5 do
  if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[i]) then return {i, redis.call('PTTL', KEYS[i])} end
end
for i = 2, 5 do
  if redis.call('INCR', KEYS[i]) == 1 then redis.call('PEXPIRE', KEYS[i], ARGV[i + 4]) end
end
redis.call('SET', KEYS[1], '1', 'PX', ARGV[1])
redis.call('DEL', KEYS[6])
redis.call('HSET', KEYS[6], 'h', ARGV[10], 'n', '0')
redis.call('PEXPIRE', KEYS[6], ARGV[11])
return {0, 0}`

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

/** Removes the code only if it is still the one whose message failed. */
const FORGET = `
if redis.call('HGET', KEYS[2], 'h') == ARGV[1] then
  redis.call('DEL', KEYS[1])
  redis.call('DEL', KEYS[2])
end
return 0`

export const unavailable = () => new AppError(503, 'UNAVAILABLE', 'Temporarily unavailable')
export const tooMany = (ms: number) => new AppError(429, 'RATE_LIMITED', 'Too many requests', undefined, Math.max(1, Math.ceil(ms / 1000)))

@Injectable()
export class OtpService {
  constructor(private readonly redis: RedisService, private readonly sms: SmsService, private readonly audit: AuditService, private readonly db: PrismaService, @Inject(ENV) private readonly env: Env) {}

  /** Never looks at the customer table: the answer cannot show whether a number has an account. */
  async request(phone: string, info: RequestInfo): Promise<void> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
    const p = this.phoneKey(phone), digest = this.digest(phone, code)
    const [status, wait] = (await this.call(RESERVE, [`otp:gap:${p}`, `otp:hour:${p}`, `otp:day:${p}`, `otp:ip:${ipSubject(info.ip ?? undefined)}`, 'otp:shop', `otp:code:${p}`],
      [OTP.gapMs, OTP.perHour, OTP.perDay, OTP.perIpHour, this.env.SMS_DAILY_LIMIT, HOUR, DAY, HOUR, DAY, digest, OTP.ttlMs])) as [number, number]
    if (status === 5) {
      if ((await this.redis.client.set('otp:shop:reported', '1', 'EX', 3_600, 'NX')) === 'OK') await this.audit.security(this.db, info, { kind: 'sms_daily_limit', severity: 'CRITICAL', details: { limit: this.env.SMS_DAILY_LIMIT } })
      throw new AppError(503, 'SMS_UNAVAILABLE', 'Messages cannot be sent now')
    }
    if (status !== 0) throw tooMany(wait)
    // Sent now, not as a job: the code would otherwise have to be stored readable in the queue.
    if ((await this.sms.sendOtp(phone, code, info.requestId)) !== 'FAILED') return // UNKNOWN may have arrived, so the code stays valid
    await this.call(FORGET, [`otp:gap:${p}`, `otp:code:${p}`], [digest]).catch(() => undefined) // the hourly and daily counts stay
    throw new AppError(503, 'SMS_UNAVAILABLE', 'Messages cannot be sent now')
  }

  /** Wrong, expired, used and locked all look the same to the caller. */
  async consume(phone: string, code: string, info: RequestInfo): Promise<boolean> {
    const r = (await this.call(VERIFY, [`otp:code:${this.phoneKey(phone)}`], [this.digest(phone, code), OTP.attempts])) as number
    if (r === 2) await this.audit.security(this.db, info, { kind: 'otp_attempts_exceeded', severity: 'WARNING', details: { phoneRef: this.phoneKey(phone).slice(0, 12) } })
    return r === 1
  }

  /** Numbers are not written to Redis in readable form. */
  private phoneKey(phone: string) { return mac(this.env.AUTH_SECRET, 'otp-phone', phone) }
  private digest(phone: string, code: string) { return mac(this.env.AUTH_SECRET, 'otp-code', phone, code) }
  private async call(script: string, keys: string[], args: (string | number)[]): Promise<unknown> {
    try { return await this.redis.client.eval(script, keys.length, ...keys, ...args) } catch { throw unavailable() }
  }
}
