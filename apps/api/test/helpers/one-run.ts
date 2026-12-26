import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import pg from 'pg'

/** Two runs on one test database would delete each other's rows. The second one stops at once and says why. */
export default async function setup() {
  for (const f of [process.env.FESGHELI_TEST_ENV]) if (f && existsSync(f)) loadEnvFile(f)
  if (!process.env.DATABASE_URL) return // unit tests alone need no database
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL })
  try { await c.connect() } catch { return } // the tests report the missing database themselves
  c.on('error', () => undefined) // some tests cut every connection of the role
  const { rows } = await c.query(`SELECT pg_try_advisory_lock(hashtext('fesgheli-test-run')) AS mine`)
  if (!rows[0].mine) { await c.end(); throw new Error('another test run is using this test database') }
  return () => c.end().catch(() => undefined)
}
