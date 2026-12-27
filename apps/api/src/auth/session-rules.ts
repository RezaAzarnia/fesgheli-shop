export interface SessionLimits { absoluteMs: number; idleMs: number; max: number }
const HOUR = 3_600_000
export const CUSTOMER_LIMITS: SessionLimits = { absoluteMs: 30 * 24 * HOUR, idleMs: 14 * 24 * HOUR, max: 10 }
export const STAFF_LIMITS: SessionLimits = { absoluteMs: 12 * HOUR, idleMs: HOUR / 2, max: 3 }
/** A tab that was loading while the token changed is not a thief. Reads only. */
export const ROTATION_GRACE_MS = 10_000
export const TOUCH_EVERY_MS = 60_000
/** Ended sessions stay this long, so that the use of an old token can still be recognised. */
export const KEEP_ENDED_DAYS = 90

interface Row { lastSeenAt: Date; expiresAt: Date; revokedAt: Date | null; revokedReason: string | null }
export type SessionState = 'ACTIVE' | 'EXPIRED' | 'REVOKED' | 'REUSED'

export function sessionState(s: Row, limits: SessionLimits, now: number, changes: boolean): SessionState {
  // Before the time limits: a copied token is just as stolen when it is used an hour later.
  if (s.revokedAt && s.revokedReason === 'ROTATED') return !changes && now - s.revokedAt.getTime() < ROTATION_GRACE_MS ? 'ACTIVE' : 'REUSED'
  if (s.expiresAt.getTime() <= now || s.lastSeenAt.getTime() + limits.idleMs <= now) return 'EXPIRED'
  return s.revokedAt ? 'REVOKED' : 'ACTIVE'
}
