import 'reflect-metadata'
import { AuditService } from '../audit/audit.service.js'
import { redactText } from '../common/redact.js'
import { parseEnv } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { fillStarterData } from './starter.js'

// node dist/catalog/starter-cli.js: categories, colours, sizes and attributes for an empty shop. A second run changes nothing.
// Opens only the database: the rest of the application (Redis, queue, routes) is not needed here.
try {
  const db = new PrismaService(parseEnv(process.env))
  try {
    await db.check() // refuses a role that can change the schema, like the application does
    process.stdout.write((await fillStarterData(db, new AuditService())) ? 'starter data written\n' : 'starter data was written before; nothing changed\n')
  } finally { await db.$disconnect() }
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exitCode = 1
}
