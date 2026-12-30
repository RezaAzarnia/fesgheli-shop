import { isIP } from 'node:net'
import { isAbsolute } from 'node:path'
import { z } from 'zod'

const flag = z.enum(['true', 'false']).transform((v) => v === 'true')
const int = (min: number, max: number, def: number) => z.coerce.number().int().min(min).max(max).default(def)
const WEAK = /^(|postgres|password|admin|root|secret|redis|change-?me.*|example.*|test|1234.*)$/i

const secretUrl = (...protocols: string[]) =>
  z.string().superRefine((value, ctx) => {
    const url = URL.canParse(value) ? new URL(value) : null
    if (!url || !protocols.includes(url.protocol)) return ctx.addIssue({ code: 'custom', message: `must be a ${protocols[0]}// URL` })
    const password = decodeURIComponent(url.password)
    if (WEAK.test(password) || password.length < 16) ctx.addIssue({ code: 'custom', message: 'needs a password of at least 16 characters that is not a default' })
  })

const origins = z.string().transform((value, ctx) => {
  const list = value.split(',').map((o) => o.trim()).filter(Boolean)
  for (const o of list) if (!URL.canParse(o) || new URL(o).origin !== o) ctx.addIssue({ code: 'custom', message: 'each origin must look like https://shop.example, without path or *' })
  return list
})

const proxies = z.string().transform((value, ctx) => {
  const list = value.split(',').map((p) => p.trim()).filter(Boolean)
  for (const p of list) {
    const [ip = '', size, more] = p.split('/'), family = isIP(ip), max = family === 6 ? 128 : 32
    // A network as wide as this would let strangers in; "everyone" is never a proxy.
    if (!family || more !== undefined || (size !== undefined && (!/^\d{1,3}$/.test(size) || Number(size) > max || Number(size) < (family === 6 ? 48 : 16)))) ctx.addIssue({ code: 'custom', message: 'each entry must be an address or a network such as 10.0.5.0/24, not wider than /16 (IPv6: /48)' })
  }
  return list
})

const key = z.string().regex(/^[0-9a-f]{64}$/, 'needs 64 hexadecimal characters: openssl rand -hex 32').refine((v) => new Set(v).size > 6, 'is not random')

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']), // no default: forgetting it must not mean "development"
    HOST: z.string().default('127.0.0.1'),
    PORT: int(1, 65535, 3100),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
    DATABASE_URL: secretUrl('postgresql:', 'postgres:'),
    DB_POOL_MAX: int(1, 50, 10),
    /** For the public pages of the shop only, so that a rush there cannot keep out customers who sign in, or staff. */
    SHOP_DB_POOL_MAX: int(1, 50, 6),
    REDIS_URL: secretUrl('redis:', 'rediss:'),
    REDIS_KEY_PREFIX: z.string().regex(/^[a-z0-9:_-]{3,32}:$/, 'must end with a colon'),
    /** Shop addresses. Only these may send changes to customer routes. */
    CORS_ORIGINS: origins.default([]),
    /** Admin panel addresses. Only these may send changes to /admin routes. */
    ADMIN_ORIGINS: origins.default([]),
    /** Signs OTP digests and CSRF tokens. Changing it only cancels codes that are on their way. */
    AUTH_SECRET: key,
    /** Encrypts the second-factor secrets of staff. Losing it means every staff member must enrol again. */
    DATA_ENCRYPTION_KEY: key,
    SMS_PROVIDER: z.enum(['none', 'sandbox']).default('none'),
    SMS_SANDBOX_FILE: z.string().optional(),
    /** Without one the checkout is closed. The sandbox takes no money and is for development only (ADR 0017). */
    PAYMENT_PROVIDER: z.enum(['none', 'sandbox']).default('none'),
    /** Upper limit of messages per day for the whole shop: protects the budget from abuse. */
    SMS_DAILY_LIMIT: int(1, 1_000_000, 2_000),
    /** Zero bits of the easiest sign-in puzzle; under more abuse 2 and 4 more. 16 is well under a second in a browser. */
    OTP_PUZZLE_BITS: int(1, 24, 16),
    /** Folder of the pictures, outside the repository. Not set: no pictures. */
    MEDIA_ROOT: z.string().refine((p) => isAbsolute(p), 'must be a full path').optional(),
    /** What stands before the key of a picture. The default is this API, for development. */
    MEDIA_BASE_URL: z.string().regex(/^(https?:\/\/[^\s?#/]+)?\/([^\s?#]*\/)?$/, 'must be an address or path that ends with a slash').default('/api/v1/media/'),
    SWAGGER_ENABLED: flag.default(false),
    /** Proxies in front of the API. Their X-Forwarded-For is believed only if they connect from TRUSTED_PROXIES. */
    TRUST_PROXY_HOPS: int(0, 5, 0),
    /** Addresses or networks of those proxies, comma separated. */
    TRUSTED_PROXIES: proxies.default([]),
    BODY_LIMIT_KB: int(1, 1024, 100),
    REQUEST_TIMEOUT_MS: int(100, 60_000, 15_000),
    RATE_LIMIT_PER_MINUTE: int(1, 10_000, 120),
    /** Reading the goods, for one address in 10 seconds: many phones of one operator share an address (docs/SECURITY_ARCHITECTURE.md, section 8). */
    SHOP_READS_PER_10_SECONDS: int(1, 10_000, 120),
  })
  .superRefine((e, ctx) => {
    if (e.AUTH_SECRET === e.DATA_ENCRYPTION_KEY) ctx.addIssue({ code: 'custom', path: ['DATA_ENCRYPTION_KEY'], message: 'must differ from AUTH_SECRET' })
    if (e.ADMIN_ORIGINS.some((o) => e.CORS_ORIGINS.includes(o))) ctx.addIssue({ code: 'custom', path: ['ADMIN_ORIGINS'], message: 'must not contain a shop address' })
    if (e.TRUSTED_PROXIES.length && !e.TRUST_PROXY_HOPS) ctx.addIssue({ code: 'custom', path: ['TRUST_PROXY_HOPS'], message: 'must be at least 1 when TRUSTED_PROXIES is set' })
    if (e.NODE_ENV !== 'production') return
    // The API speaks plain HTTP, so a proxy with TLS is always in front of it. Without this every visitor would share one address.
    if (!e.TRUST_PROXY_HOPS) ctx.addIssue({ code: 'custom', path: ['TRUST_PROXY_HOPS'], message: 'must be the number of proxies in front, at least 1, in production' })
    if (!e.TRUSTED_PROXIES.length) ctx.addIssue({ code: 'custom', path: ['TRUSTED_PROXIES'], message: 'must name the addresses of the proxies in production' })
    if (e.OTP_PUZZLE_BITS < 16) ctx.addIssue({ code: 'custom', path: ['OTP_PUZZLE_BITS'], message: 'must be at least 16 in production' })
    if (e.SMS_PROVIDER === 'sandbox') ctx.addIssue({ code: 'custom', path: ['SMS_PROVIDER'], message: 'sandbox is not allowed in production' })
    if (e.PAYMENT_PROVIDER === 'sandbox') ctx.addIssue({ code: 'custom', path: ['PAYMENT_PROVIDER'], message: 'sandbox is not allowed in production' })
    if (e.SMS_SANDBOX_FILE) ctx.addIssue({ code: 'custom', path: ['SMS_SANDBOX_FILE'], message: 'is not allowed in production' })
    if (e.MEDIA_ROOT) ctx.addIssue({ code: 'custom', path: ['MEDIA_ROOT'], message: 'is not allowed in production until the place of the pictures is decided (D-19)' })
    if (e.MEDIA_BASE_URL.startsWith('http://')) ctx.addIssue({ code: 'custom', path: ['MEDIA_BASE_URL'], message: 'must use https in production' })
    if (e.SWAGGER_ENABLED) ctx.addIssue({ code: 'custom', path: ['SWAGGER_ENABLED'], message: 'must be false in production' })
    if ([...e.CORS_ORIGINS, ...e.ADMIN_ORIGINS].some((o) => !o.startsWith('https://'))) ctx.addIssue({ code: 'custom', path: ['CORS_ORIGINS'], message: 'must use https in production' })
    if (e.LOG_LEVEL === 'debug') ctx.addIssue({ code: 'custom', path: ['LOG_LEVEL'], message: 'debug is not allowed in production' })
  })

export type Env = Readonly<z.infer<typeof schema>>
export const ENV = Symbol('ENV')

/** Throws with variable names and reasons only. Values never appear in the message. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  if (source['MIGRATE_DATABASE_URL']) throw new Error('Invalid environment:\n- MIGRATE_DATABASE_URL: the API must not receive the migration role')
  const result = schema.safeParse(source)
  if (result.success) return Object.freeze(result.data)
  const lines = result.error.issues.map((i) => `- ${i.path.join('.') || 'environment'}: ${i.code === 'custom' ? i.message : 'missing or not valid'}`)
  throw new Error(`Invalid environment:\n${lines.join('\n')}`)
}
