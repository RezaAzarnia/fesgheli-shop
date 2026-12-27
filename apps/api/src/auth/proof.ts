import { createHash } from 'node:crypto'
import { isToken, mac, newToken, safeEqual } from '../common/tokens.js'

export const PUZZLE_MS = 300_000

/**
 * A small sum that the browser works out before a message is sent. Asked for only while there are signs of abuse.
 * It needs no outside service and shows the customer nothing to solve. It makes mass requests cost computing time;
 * it does not prove that a person is there, so the limits in otp.service.ts stay the real protection of the budget.
 */
export function newPuzzle(secret: string, phone: string, bits: number, now = Date.now()): string {
  const id = newToken()
  return `${now}.${bits}.${id}.${mac(secret, 'otp-puzzle', phone, String(now), String(bits), id)}`
}

/** fresh: handed out moments ago, so the attack may have grown while the customer's phone was working on it. */
export interface Work { bits: number; id: string; fresh: boolean }
/** The work that was really done for this number, or null: forged, too old, for another number, or not solved. */
export function checkWork(secret: string, phone: string, puzzle: string | undefined, solution: string | undefined, now = Date.now()): Work | null {
  const [at = '', bits = '', id = '', sum = ''] = (puzzle ?? '').split('.')
  if (!/^\d{13}$/.test(at) || !/^\d{1,2}$/.test(bits) || !isToken(id) || solution === undefined) return null
  if (!safeEqual(sum, mac(secret, 'otp-puzzle', phone, at, bits, id)) || now - Number(at) >= PUZZLE_MS) return null
  return zeroBits(puzzle!, solution) >= Number(bits) ? { bits: Number(bits), id, fresh: now - Number(at) < 30_000 } : null
}

/** Zero bits at the start of SHA-256("<puzzle>.<solution>"). The browser counts up from 0 until there are enough. */
export function zeroBits(puzzle: string, solution: string): number {
  let n = 0
  for (const byte of createHash('sha256').update(`${puzzle}.${solution}`).digest()) { if (byte) return n + Math.clz32(byte) - 24; n += 8 }
  return n
}
