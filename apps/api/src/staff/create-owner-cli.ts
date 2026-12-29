import 'reflect-metadata'
import { parseArgs } from 'node:util'
import { AuditService } from '../audit/audit.service.js'
import { redactText } from '../common/redact.js'
import { parseEnv } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { SecondFactor } from './second-factor.js'
import { StaffAdmin } from './staff-admin.js'
import { StaffSessions } from './staff-sessions.js'

// node dist/staff/create-owner-cli.js --email a@b.example --name "Full Name" [--reset]
// Opens only the database: a lost access can be reset while Redis or the job queue is down.
// Sets no password: it prints a link that works once, for 48 hours. Whoever can run this can already read the server's secrets.
try {
  const { values } = parseArgs({ options: { email: { type: 'string' }, name: { type: 'string', default: '' }, reset: { type: 'boolean', default: false } } })
  const email = values.email?.trim().toLowerCase() ?? ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('--email is missing or not valid')
  if (!values.reset && values.name.trim().length < 2) throw new Error('--name is missing')
  const env = parseEnv({ ...process.env, LOG_LEVEL: 'silent' })
  const db = new PrismaService(env), audit = new AuditService()
  try {
    await db.check() // refuses a role that can change the schema, like the application does
    const r = await new StaffAdmin(db, new SecondFactor(env), new StaffSessions(db, audit), audit).bootstrapOwner({ email, fullName: values.name.trim() }, values.reset, { requestId: 'server-command', ip: null, userAgent: null })
    process.stdout.write(`Open once, before ${r.setupExpiresAt.toISOString()}. Do not send it through a public channel:\n${env.ADMIN_ORIGINS[0] ?? ''}/setup#${r.setupToken}\n`)
  } finally { await db.$disconnect() }
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exitCode = 1
}
