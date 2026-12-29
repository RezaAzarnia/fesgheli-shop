import { type CanActivate, type ExecutionContext, Injectable, Logger, SetMetadata } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { NextFunction, Request, Response } from 'express'
import { AppError, sendProblem } from '../common/problem.js'
import { ipNetwork, ipSubject, RateLimiter, type Verdict } from './rate-limiter.js'

export interface RatePolicy { name: string; limit: number; windowMs: number }
const KEY = 'rate-policy'
/** High, because an operator may put many customers into one /48: it stops a machine, not a neighbourhood. */
const NETWORK_FACTOR = 20

/** Extra limit for a sensitive route (sign-in, OTP, checkout). Refuses requests when Redis is down. */
export const RateLimit = (policy: RatePolicy) => SetMetadata(KEY, policy)

function setHeaders(res: Response, v: Verdict) {
  const reset = Math.max(1, Math.ceil(v.resetMs / 1000))
  res.set({ 'RateLimit-Limit': String(v.limit), 'RateLimit-Remaining': String(v.remaining), 'RateLimit-Reset': String(reset) })
  if (!v.allowed) res.set('Retry-After', String(reset))
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly limiter: RateLimiter) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const policy = this.reflector.getAllAndOverride<RatePolicy | undefined>(KEY, [ctx.getHandler(), ctx.getClass()])
    if (!policy) return true
    const http = ctx.switchToHttp()
    const ip = http.getRequest<Request>().ip
    let v: Verdict
    try {
      v = await this.limiter.consume(policy.name, ipSubject(ip), policy.limit, policy.windowMs)
      const net = ipNetwork(ip)
      if (v.allowed && net !== ipSubject(ip)) {
        const wide = await this.limiter.consume(`${policy.name}:net`, net, policy.limit * NETWORK_FACTOR, policy.windowMs)
        if (!wide.allowed) v = wide
      }
    } catch {
      throw new AppError(503, 'UNAVAILABLE', 'Temporarily unavailable')
    }
    setHeaders(http.getResponse<Response>(), v)
    if (!v.allowed) throw new AppError(429, 'RATE_LIMITED', 'Too many requests')
    return true
  }
}

/** What every visitor reads and nobody signs in for. Written out: a new route has the small budget until it is added here. */
const SHOP_READ = /^\/api\/v1\/(?:products|categories|collections|redirects|shop-texts)(?:\/|$)/i

/** So many answers of the shop at one time for one address, in each process. The database has 6 connections for them: the rest stay free for others. */
const AT_ONCE = 4

/** A line for each address: who sends many questions at once waits for the own ones, not everybody else. As short as the budget allows. */
export function oneLinePerAddress(atOnce: number) {
  const lines = new Map<string, { busy: number; waiting: (() => void)[] }>()
  return (subject: string, res: Pick<Response, 'once' | 'closed'>, go: () => void) => {
    const line = lines.get(subject) ?? { busy: 0, waiting: [] }; lines.set(subject, line)
    const start = () => {
      if (res.closed) return leave() // gone while waiting
      res.once('close', leave); go()
    }
    const leave = () => { const next = line.waiting.shift(); if (next) next(); else if (--line.busy === 0) lines.delete(subject) }
    if (line.busy < atOnce) { line.busy++; start() } else line.waiting.push(start)
  }
}

/**
 * Baseline for every path, including unknown ones, before the body is read. Browsing continues if Redis is down.
 * Reading the goods has a budget of its own, in a short window: nobody can spend a whole minute at once, and whoever is refused waits seconds.
 */
export function baselineLimit(limiter: RateLimiter, perMinute: number, readsPer10s: number) {
  const log = new Logger('RateLimit')
  const inLine = oneLinePerAddress(AT_ONCE)
  let lastWarning = 0
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.path === '/health/live') return next()
    const read = (req.method === 'GET' || req.method === 'HEAD') && SHOP_READ.test(req.path)
    try {
      const v = read ? await limiter.consume('shop', ipSubject(req.ip), readsPer10s, 10_000) : await limiter.consume('all', ipSubject(req.ip), perMinute, 60_000)
      setHeaders(res, v)
      if (!v.allowed) return sendProblem(res, 429, 'RATE_LIMITED', 'Too many requests')
    } catch {
      if (Date.now() - lastWarning > 60_000) { lastWarning = Date.now(); log.warn('redis is down: the baseline limit is not applied') }
    }
    if (read) inLine(ipSubject(req.ip), res, next); else next()
  }
}
