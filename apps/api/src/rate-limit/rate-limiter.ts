import { Injectable } from '@nestjs/common'
import { isIPv6 } from 'node:net'
import { RedisService } from '../infra/redis.service.js'

export interface Verdict { allowed: boolean; limit: number; remaining: number; resetMs: number }

/**
 * Fixed window counter shared by every API process. One script, so counting and expiry cannot be separated:
 * a crash between INCR and PEXPIRE would otherwise lock a caller out for ever.
 */
export const WINDOW_SCRIPT = `
local n = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {n, ttl}`

@Injectable()
export class RateLimiter {
  constructor(private readonly redis: RedisService) {}

  async consume(policy: string, subject: string, limit: number, windowMs: number): Promise<Verdict> {
    const [n, ttl] = (await this.redis.client.eval(WINDOW_SCRIPT, 1, `rl:${policy}:${subject}`, windowMs)) as [number, number]
    return { allowed: n <= limit, limit, remaining: Math.max(0, limit - n), resetMs: ttl }
  }
}

/** One IPv6 customer usually owns a whole /64, so the /64 is the unit. */
export function ipSubject(ip: string | undefined): string {
  if (!ip) return 'unknown'
  const v4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)
  if (v4) return v4[1]!
  if (!isIPv6(ip)) return ip
  const [head = '', tail] = ip.split('%')[0]!.toLowerCase().split('::')
  const left = head ? head.split(':') : []
  const right = tail ? tail.split(':') : []
  const full = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right]
  return `${full.slice(0, 4).map((h) => h.replace(/^0+(?=.)/, '')).join(':')}::/64`
}
