import 'reflect-metadata'
import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'

// Local runs get files outside the repository from fesgheli.ps1; CI sets the variables directly.
for (const f of [process.env.FESGHELI_TEST_ENV, process.env.FESGHELI_TEST_MIGRATE_ENV]) if (f && existsSync(f)) loadEnvFile(f)

// Tests write and delete. They must never reach the development database.
for (const name of ['DATABASE_URL', 'MIGRATE_DATABASE_URL']) {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set. Run: scripts\\test.cmd, or set FESGHELI_TEST_ENV`)
  if (!new URL(value).pathname.endsWith('_test')) throw new Error(`${name} does not point to a database whose name ends with _test`)
}
if (process.env.NODE_ENV !== 'test') throw new Error('NODE_ENV must be "test"')
