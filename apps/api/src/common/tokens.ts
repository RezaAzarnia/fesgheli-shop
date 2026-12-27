import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/** 256 random bits. The browser gets the token; the database gets only its hash, so a stolen backup signs nobody in. */
export const newToken = () => randomBytes(32).toString('base64url')
export const isToken = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)
export const sha256 = (v: string) => new Uint8Array(createHash('sha256').update(v).digest())

/** The label keeps the uses of one secret apart: a value made for one purpose is worthless for another. */
export const mac = (secret: string, label: string, ...parts: string[]) => createHmac('sha256', secret).update([label, ...parts].join('\n')).digest('base64url')

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

const VERSION = 1
/** AES-256-GCM. "owner" is authenticated too: a value copied to another person's row cannot be opened. */
export function encrypt(keyHex: string, owner: string, plain: Uint8Array): Uint8Array<ArrayBuffer> {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv).setAAD(Buffer.from(owner))
  const body = Buffer.concat([c.update(plain), c.final()])
  return new Uint8Array(Buffer.concat([Buffer.from([VERSION]), iv, c.getAuthTag(), body]))
}
export function decrypt(keyHex: string, owner: string, sealed: Uint8Array): Buffer {
  const b = Buffer.from(sealed)
  if (b[0] !== VERSION) throw new Error('unknown encryption version')
  const d = createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), b.subarray(1, 13), { authTagLength: 16 }).setAAD(Buffer.from(owner)).setAuthTag(b.subarray(13, 29))
  return Buffer.concat([d.update(b.subarray(29)), d.final()])
}
