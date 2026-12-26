import { BlockList, isIP } from 'node:net'
import type { NextFunction, Request, Response } from 'express'
import type { Env } from '../config/env.js'
import { sendProblem } from './problem.js'

/** For Express "trust proxy": hop 0 is the connection itself. A forwarded address counts only if every step came from a known proxy. */
export function trustProxy(env: Pick<Env, 'TRUST_PROXY_HOPS' | 'TRUSTED_PROXIES'>): number | ((address: string | undefined, hop: number) => boolean) {
  if (!env.TRUSTED_PROXIES.length) return env.TRUST_PROXY_HOPS // development and tests only: production refuses this
  const known = isKnownProxy(env.TRUSTED_PROXIES)
  return (address, hop) => hop < env.TRUST_PROXY_HOPS && known(address)
}

export function isKnownProxy(proxies: string[]) {
  const list = new BlockList()
  for (const p of proxies) { const [ip = '', size] = p.split('/'), v = isIP(ip) === 6 ? 'ipv6' : 'ipv4'; if (size) list.addSubnet(ip, Number(size), v); else list.addAddress(ip, v) }
  return (address: string | undefined): boolean => {
    const ip = (address ?? '').replace(/^::ffff:(?=\d+\.)/i, '')
    return isIP(ip) !== 0 && list.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4')
  }
}

/**
 * Refuses what did not come through the proxy, and what the proxy sent without the visitor's address.
 * Otherwise a wrong setting would go unseen: limits would hit everyone together, or be avoided. Health checks come from inside.
 */
export function onlyThroughProxy(env: Pick<Env, 'TRUST_PROXY_HOPS' | 'TRUSTED_PROXIES'>) {
  const known = isKnownProxy(env.TRUSTED_PROXIES)
  return (req: Request, res: Response, next: NextFunction) => {
    if (!env.TRUSTED_PROXIES.length || req.path === '/health/live' || req.path === '/health/ready') return next()
    if (known(req.socket.remoteAddress) && req.ip && isIP(req.ip) && !known(req.ip)) return next()
    req.log?.warn({ direct: !known(req.socket.remoteAddress) }, 'refused: not a visitor behind a trusted proxy. Check TRUST_PROXY_HOPS, TRUSTED_PROXIES and the proxy')
    sendProblem(res, 403, 'PROXY_REQUIRED', 'Not allowed')
  }
}
