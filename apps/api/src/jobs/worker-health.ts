import { hostname } from 'node:os'
import pg from 'pg'
import { JOBS_SCHEMA } from './job.js'

// Container health check: the worker has no port, but it renews its row in the database while it is alive.
const c = new pg.Client({ connectionString: process.env['DATABASE_URL'], connectionTimeoutMillis: 3_000, query_timeout: 3_000 })
try {
  await c.connect()
  const { rowCount } = await c.query(`SELECT 1 FROM ${JOBS_SCHEMA}.instance WHERE host=$1 AND stopped_on IS NULL AND heartbeat_on > now() - interval '3 minutes'`, [hostname()])
  process.exitCode = rowCount ? 0 : 1
} catch { process.exitCode = 1 } finally { await c.end().catch(() => undefined) }
