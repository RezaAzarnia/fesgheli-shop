import { randomUUID } from 'node:crypto'
import { Writable } from 'node:stream'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { Redis } from 'ioredis'
import pg from 'pg'
import { createApp } from '../../src/app.js'
import type { AppOptions } from '../../src/app.module.js'
import { parseEnv } from '../../src/config/env.js'

export const testEnv = (over: Record<string, string> = {}) => {
  const { MIGRATE_DATABASE_URL: _drop, ...rest } = process.env
  // A prefix per app: parallel files must not share rate-limit counters.
  return parseEnv({ ...rest, REDIS_KEY_PREFIX: `fes:test:${randomUUID().slice(0, 8)}:`, RATE_LIMIT_PER_MINUTE: '5000', SHOP_READS_PER_10_SECONDS: '10000', LOG_LEVEL: 'info', ...over })
}

export function capture() {
  const lines: string[] = []
  const stream = new Writable({ write(chunk, _enc, cb) { lines.push(String(chunk)); cb() } })
  return { stream, text: () => lines.join('') }
}

export async function startApp(over: Record<string, string> = {}, options: AppOptions = {}): Promise<{ app: NestExpressApplication; url: string }> {
  const app = await createApp(testEnv(over), { logStream: capture().stream, ...options })
  await app.listen(0, '127.0.0.1')
  return { app, url: (await app.getUrl()).replace('[::1]', '127.0.0.1') }
}

export const redisClient = () => new Redis(process.env.REDIS_URL!, { maxRetriesPerRequest: 1, commandTimeout: 5_000 })

export async function withDb<T>(url: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({ connectionString: url })
  await c.connect()
  try { return await fn(c) } finally { await c.end() }
}
export const asApp = <T>(fn: (c: pg.Client) => Promise<T>) => withDb(process.env.DATABASE_URL!, fn)
export const asMigrator = <T>(fn: (c: pg.Client) => Promise<T>) => withDb(process.env.MIGRATE_DATABASE_URL!, fn)
