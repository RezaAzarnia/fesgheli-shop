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

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']), // no default: forgetting it must not mean "development"
    HOST: z.string().default('127.0.0.1'),
    PORT: int(1, 65535, 3100),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
    DATABASE_URL: secretUrl('postgresql:', 'postgres:'),
    DB_POOL_MAX: int(1, 50, 10),
    REDIS_URL: secretUrl('redis:', 'rediss:'),
    REDIS_KEY_PREFIX: z.string().regex(/^[a-z0-9:_-]{3,32}:$/, 'must end with a colon'),
    CORS_ORIGINS: origins.default([]),
    SWAGGER_ENABLED: flag.default(false),
    TRUST_PROXY_HOPS: int(0, 5, 0),
    BODY_LIMIT_KB: int(1, 1024, 100),
    REQUEST_TIMEOUT_MS: int(100, 60_000, 15_000),
    RATE_LIMIT_PER_MINUTE: int(1, 10_000, 120),
  })
  .superRefine((e, ctx) => {
    if (e.NODE_ENV !== 'production') return
    if (e.SWAGGER_ENABLED) ctx.addIssue({ code: 'custom', path: ['SWAGGER_ENABLED'], message: 'must be false in production' })
    if (e.CORS_ORIGINS.some((o) => !o.startsWith('https://'))) ctx.addIssue({ code: 'custom', path: ['CORS_ORIGINS'], message: 'must use https in production' })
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
