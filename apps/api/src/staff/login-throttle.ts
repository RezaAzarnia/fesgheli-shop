import { Inject, Injectable } from '@nestjs/common'
import type { RequestInfo } from '../access/access.js'
import { tooMany, unavailable } from '../auth/otp.service.js'
import { mac } from '../common/tokens.js'
import { ENV, type Env } from '../config/env.js'
import { RedisService } from '../infra/redis.service.js'
import { ipSubject } from '../rate-limit/rate-limiter.js'

const DAY = 86_400_000
/** From this many attempts on, each one adds a delay: 1, 2, 4, 8, 15, 15 … minutes. Never a permanent lock. */
const SAME_PLACE = 5
/** For one account from all unknown browsers together. A browser that signed in before has its own counter and is not kept out. */
const ANYWHERE = 50

/** Counted before the password is checked, so parallel guesses cannot slip through. KEYS: count, delay (, count, delay). Returns wait, delays started */
const ATTEMPT = `
for i = 2, #KEYS, 2 do
  local wait = redis.call('PTTL', KEYS[i])
  if wait > 0 then return {wait, 0} end
end
local started = 0
for i = 1, #KEYS, 2 do
  local n = redis.call('INCR', KEYS[i])
  if n == 1 then redis.call('PEXPIRE', KEYS[i], ARGV[1]) end
  local over = n - tonumber(ARGV[i == 1 and 2 or 3])
  if over >= 0 then
    local ms = 60000 -- doubled as a whole number: "2 ^ n" is a fraction type in newer Lua versions, which PX refuses
    while over > 0 and ms < 900000 do ms = ms * 2; over = over - 1 end
    if ms > 900000 then ms = 900000 end
    redis.call('SET', KEYS[i + 1], '1', 'PX', ms)
    started = i
  end
end
return {0, started}`

/** KEYS: ticket. Returns the staff id while attempts are left. */
const TICKET = `
local v = redis.call('HGET', KEYS[1], 's')
if not v then return false end
if redis.call('HINCRBY', KEYS[1], 'n', 1) > 5 then
  redis.call('DEL', KEYS[1])
  return false
end
return v`

@Injectable()
export class LoginThrottle {
  constructor(private readonly redis: RedisService, @Inject(ENV) private readonly env: Env) {}

  private keys(email: string, known: string | null, info: RequestInfo) {
    const who = mac(this.env.AUTH_SECRET, 'staff-login', email), place = `${who}:${known ? `known:${known}` : ipSubject(info.ip ?? undefined)}`
    return [`login:n:${place}`, `login:w:${place}`, ...(known ? [] : [`login:n:${who}`, `login:w:${who}`])]
  }
  /** Tells which delay this attempt has started, so that it can be recorded. */
  async attempt(email: string, known: string | null, info: RequestInfo): Promise<'none' | 'place' | 'account'> {
    const keys = this.keys(email, known, info)
    const [wait, started] = (await this.run(() => this.redis.client.eval(ATTEMPT, keys.length, ...keys, DAY, SAME_PLACE, ANYWHERE))) as [number, number]
    if (wait > 0) throw tooMany(wait)
    return started === 3 ? 'account' : started === 1 ? 'place' : 'none'
  }
  /** After a complete sign-in only. A right password with a wrong second factor keeps counting. */
  async clear(email: string, known: string | null, info: RequestInfo): Promise<void> {
    // A known browser clears only its own count: the owner's sign-in must not give an attacker a fresh start.
    await this.redis.client.del(...this.keys(email, known, info)).catch(() => 0)
  }

  async openTicket(hash: string, value: string, ttlMs: number): Promise<void> {
    await this.run(() => this.redis.client.eval(`redis.call('HSET', KEYS[1], 's', ARGV[1], 'n', '0') return redis.call('PEXPIRE', KEYS[1], ARGV[2])`, 1, `mfa:${hash}`, value, ttlMs))
  }
  async useTicket(hash: string): Promise<string | null> { return (await this.run(() => this.redis.client.eval(TICKET, 1, `mfa:${hash}`))) as string | null }
  /** True for exactly one caller. */
  async closeTicket(hash: string): Promise<boolean> { return (await this.run(() => this.redis.client.del(`mfa:${hash}`))) === 1 }

  private async run<T>(fn: () => Promise<T>): Promise<T> { try { return await fn() } catch { throw unavailable() } }
}
