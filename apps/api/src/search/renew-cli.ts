import 'reflect-metadata'
import { redactText } from '../common/redact.js'
import { parseEnv } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { renewAll } from './search-text.js'

// node dist/search/renew-cli.js: writes the search text of every product again. Needed for goods from before the search, and after a change of fold.ts.
try {
  const db = new PrismaService(parseEnv({ ...process.env, LOG_LEVEL: 'silent' }))
  try { await db.check(); process.stdout.write(`${await db.change(renewAll)} search texts were not up to date and were written again\n`) } finally { await db.$disconnect() }
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exitCode = 1
}
