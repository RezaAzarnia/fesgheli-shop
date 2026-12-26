import type { Request, Response } from 'express'
import { mac } from '../auth/tokens.js'

export type Area = 'shop' | 'admin'
/** "__Host-" makes the browser refuse the cookie unless it is Secure, has no Domain and covers "/": no other subdomain can plant one. */
const COOKIE = { shop: { name: '__Host-fsid', sameSite: 'lax' }, admin: { name: '__Host-fadm', sameSite: 'strict' } } as const
const flags = (a: Area) => ({ httpOnly: true, secure: true, sameSite: COOKIE[a].sameSite, path: '/' })

export const setSessionCookie = (res: Response, area: Area, token: string, expiresAt: Date) => res.cookie(COOKIE[area].name, token, { ...flags(area), expires: expiresAt })
export const clearSessionCookie = (res: Response, area: Area) => res.clearCookie(COOKIE[area].name, flags(area))
export function readSessionCookie(req: Request, area: Area): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === COOKIE[area].name) return part.slice(i + 1).trim()
  }
  return undefined
}
/** Bound to one session: a token from another session, or from before sign-in, is refused. */
export const csrfToken = (secret: string, area: Area, sessionId: string) => mac(secret, 'csrf', area, sessionId)
