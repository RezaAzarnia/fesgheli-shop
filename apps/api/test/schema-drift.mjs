// The database after all migrations must equal prisma/schema.prisma. A changed copy must be noticed, which proves that the check works.
// Not a Vitest test: loading the Prisma command line reads 41 MB and takes 4 to 27 s on a busy PC, the comparison itself under 1 s.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEnvFile } from 'node:process'

const f = process.env.FESGHELI_TEST_MIGRATE_ENV
if (f && existsSync(f)) loadEnvFile(f)
if (!process.env.MIGRATE_DATABASE_URL) { console.error('MIGRATE_DATABASE_URL is not set'); process.exit(1) }

const diff = (schema) => new Promise((resolve) => {
  const p = spawn(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-config-datasource', '--to-schema', schema, '--exit-code'], { env: { ...process.env, CHECKPOINT_DISABLE: '1' } })
  let out = ''
  p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { out += d })
  p.on('close', (code) => resolve({ code, out }))
})
const dir = mkdtempSync(join(tmpdir(), 'fesgheli-schema-'))
try {
  const text = readFileSync('prisma/schema.prisma', 'utf8')
  writeFileSync(join(dir, 'changed.prisma'), `${text}\nmodel DriftProbe {\n  id Int @id\n}\n`)
  const [same, changed] = await Promise.all([diff('prisma/schema.prisma'), diff(join(dir, 'changed.prisma'))])
  // Exit codes of Prisma: 0 equal, 2 different, 1 error.
  if (same.code !== 0) { console.error(`the database does not match schema.prisma (exit ${same.code}):\n${same.out}`); process.exitCode = 1 }
  if (changed.code !== 2) { console.error(`the check did not notice a changed schema (exit ${changed.code}):\n${changed.out}`); process.exitCode = 1 }
  if (!process.exitCode) console.log('the database matches schema.prisma; a changed schema is noticed')
} finally { rmSync(dir, { recursive: true, force: true }) }
