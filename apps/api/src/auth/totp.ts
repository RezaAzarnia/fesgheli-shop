import { createHmac, randomBytes } from 'node:crypto'
import { safeEqual } from '../common/tokens.js'

// RFC 6238 with the values every authenticator app uses: SHA-1, 30 s, 6 digits. Checked with the vectors of the RFC.
export const STEP_SECONDS = 30
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export const newTotpSecret = () => new Uint8Array(randomBytes(20))
export const totpStep = (nowMs: number) => Math.floor(nowMs / 1000 / STEP_SECONDS)

export function totpAt(secret: Uint8Array, step: number, digits = 6): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const h = createHmac('sha1', secret).update(counter).digest()
  const o = h[h.length - 1]! & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** digits).padStart(digits, '0')
}

/** The step a code belongs to, allowing 30 s of clock difference, or null. The caller must refuse a step that was used before. */
export function matchTotp(secret: Uint8Array, code: string, nowMs: number): number | null {
  const now = totpStep(nowMs)
  let hit: number | null = null
  for (const step of [now - 1, now, now + 1]) if (safeEqual(totpAt(secret, step), code)) hit = step
  return hit
}

export function base32(data: Uint8Array): string {
  let bits = 0, value = 0, out = ''
  for (const b of data) {
    value = (value << 8) | b; bits += 8
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5 }
  }
  return bits ? out + ALPHABET[(value << (5 - bits)) & 31] : out
}
export const otpauthUri = (secret: Uint8Array, email: string) => `otpauth://totp/${encodeURIComponent(`Fesgheli:${email}`)}?secret=${base32(secret)}&issuer=Fesgheli&algorithm=SHA1&digits=6&period=30`

/** Ten codes of 50 bits for the day the phone is lost. Attempts are limited, and each works once. */
export function newRecoveryCodes(): string[] {
  return Array.from({ length: 10 }, () => base32(randomBytes(7)).slice(0, 10).replace(/^(.{5})/, '$1-'))
}
export const normaliseRecoveryCode = (v: string) => v.toUpperCase().replace(/[^A-Z2-7]/g, '')
