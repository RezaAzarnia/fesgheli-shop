import { argon2, type Argon2Parameters, randomBytes, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { COMMON_PASSWORDS } from './common-passwords.js'

// 64 MiB, 3 passes: above the OWASP minimum for Argon2id. Measured per server in Phase 7; old hashes are renewed at sign-in.
const M = 65_536, T = 3, P = 1
const derive = promisify(argon2) as unknown as (algorithm: 'argon2id', p: Argon2Parameters) => Promise<Buffer>
const b64 = (b: Buffer) => b.toString('base64').replace(/=+$/, '')
/** The same password typed on two keyboards must give the same bytes. */
const bytes = (password: string) => Buffer.from(password.normalize('NFKC'))

/** Each hash takes 64 MiB. Without a queue, a burst of sign-ins could use up the memory of the server. */
// Two of Node's four worker threads: the others stay free, or name lookups for new connections would wait behind sign-ins.
const MAX_PARALLEL = 2, MAX_WAITING = 40
let running = 0
const waiting: (() => void)[] = []
export class PasswordBusyError extends Error {}
async function slot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) {
    if (waiting.length >= MAX_WAITING) throw new PasswordBusyError('too many password checks at once')
    await new Promise<void>((r) => waiting.push(r)) // the slot is handed over, "running" stays the same
  } else running++
  try { return await work() } finally {
    const next = waiting.shift()
    if (next) next(); else running--
  }
}

export async function hashPassword(password: string): Promise<string> {
  const nonce = randomBytes(16)
  const h = await slot(() => derive('argon2id', { message: bytes(password), nonce, memory: M, passes: T, parallelism: P, tagLength: 32 }))
  return `$argon2id$v=19$m=${M},t=${T},p=${P}$${b64(nonce)}$${b64(h)}`
}

export async function verifyPassword(encoded: string, password: string): Promise<{ ok: boolean; outdated: boolean }> {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(encoded)
  if (!m) return { ok: false, outdated: false }
  const [memory, passes, parallelism] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const want = Buffer.from(m[5]!, 'base64')
  const got = await slot(() => derive('argon2id', { message: bytes(password), nonce: Buffer.from(m[4]!, 'base64'), memory, passes, parallelism, tagLength: want.length }))
  return { ok: timingSafeEqual(got, want), outdated: memory !== M || passes !== T || parallelism !== P }
}

/** Used when the account does not exist, so that both answers take the same time. Made at start; a failure is not remembered. */
let dummy: Promise<string> | undefined
export const dummyHash = () => (dummy ??= hashPassword(randomBytes(16).toString('hex')).catch((e) => { dummy = undefined; throw e }))

export const PASSWORD_MIN = 12, PASSWORD_MAX = 128
/** Length and known-bad lists, no "one capital, one digit" rules: those make passwords worse (NIST SP 800-63B). */
export function passwordProblem(password: string, personal: string[]): 'TOO_SHORT' | 'TOO_LONG' | 'TOO_COMMON' | 'TOO_PERSONAL' | null {
  const p = password.normalize('NFKC').toLowerCase()
  if ([...p].length < PASSWORD_MIN) return 'TOO_SHORT'
  if (password.length > PASSWORD_MAX) return 'TOO_LONG'
  if (COMMON_PASSWORDS.has(p) || new Set(p).size < 5 || /^(.{1,6})\1+$/.test(p) || isSequence(p)) return 'TOO_COMMON'
  const words = [...personal.flatMap((s) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u)), 'fesgheli', 'fesgholi', 'فسقلی'].filter((w) => w.length >= 4)
  const rest = words.reduce((left, w) => left.replaceAll(w, ''), p)
  if (rest !== p && rest.length < 8) return 'TOO_PERSONAL'
  return null
}
function isSequence(p: string): boolean {
  let steps = 0
  for (let i = 1; i < p.length; i++) if (Math.abs(p.charCodeAt(i) - p.charCodeAt(i - 1)) === 1) steps++
  return steps >= p.length - 2
}
