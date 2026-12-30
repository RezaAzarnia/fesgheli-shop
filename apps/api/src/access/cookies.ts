import type { Request, Response } from 'express'
import { isToken, mac, newToken, safeEqual } from '../common/tokens.js'

export type Area = 'shop' | 'admin'
/** "__Host-" makes the browser refuse the cookie unless it is Secure, has no Domain and covers "/": no other subdomain can plant one. */
const COOKIE = { shop: { name: '__Host-fsid', sameSite: 'lax' }, admin: { name: '__Host-fadm', sameSite: 'strict' } } as const
const flags = (a: Area) => ({ httpOnly: true, secure: true, sameSite: COOKIE[a].sameSite, path: '/' })

export const setSessionCookie = (res: Response, area: Area, token: string, expiresAt: Date) => res.cookie(COOKIE[area].name, token, { ...flags(area), expires: expiresAt })
export const clearSessionCookie = (res: Response, area: Area) => res.clearCookie(COOKIE[area].name, flags(area))
export const readSessionCookie = (req: Request, area: Area) => readCookie(req, COOKIE[area].name)
function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return undefined
}
/**
 * "This browser has signed in to this account before." It opens nothing. It only gives the browser its own counters,
 * so that a stranger who uses up the limits of an account does not keep its owner out.
 */
const EXTRA = { shop: '__Host-fkb', admin: '__Host-fka', setup: '__Host-fset', cart: '__Host-fcart' } as const
export function setExtraCookie(res: Response, kind: keyof typeof EXTRA, value: string, days: number) { res.cookie(EXTRA[kind], value, { httpOnly: true, secure: true, sameSite: kind === 'shop' || kind === 'cart' ? 'lax' : 'strict', path: '/', maxAge: days * 86_400_000 }) }
export const clearExtraCookie = (res: Response, kind: keyof typeof EXTRA) => res.clearCookie(EXTRA[kind], { httpOnly: true, secure: true, sameSite: 'lax', path: '/' })
export const readExtraCookie = (req: Request, kind: keyof typeof EXTRA) => readCookie(req, EXTRA[kind])
export const KNOWN_DAYS = 180
/** "Stamp" is something that changes when old marks must stop working, such as the time of the last password change. */
export function knownBrowser(secret: string, area: Area, account: string, stamp = '', now = Date.now()) {
  const id = newToken()
  return `${now}.${id}.${mac(secret, 'known-browser', area, account, stamp, String(now), id)}`
}
/** The id of the mark, or null if it is missing, forged, too old, or made for something else. */
export function knownBrowserId(value: string | undefined, secret: string, area: Area, account: string, stamp = '', now = Date.now()): string | null {
  const [at = '', id = '', sum = ''] = (value ?? '').split('.')
  if (!/^\d{13}$/.test(at) || !isToken(id) || !safeEqual(sum, mac(secret, 'known-browser', area, account, stamp, at, id))) return null
  return now - Number(at) < KNOWN_DAYS * 86_400_000 ? id : null
}

/** Bound to one session: a token from another session, or from before sign-in, is refused. */
export const csrfToken = (secret: string, area: Area, sessionId: string) => mac(secret, 'csrf', area, sessionId)
