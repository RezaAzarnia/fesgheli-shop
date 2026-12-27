import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { AppModule } from '../app.module.js'
import { AuditService } from '../audit/audit.service.js'
import { redactText } from '../common/redact.js'
import { parseEnv } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { fillStarterData } from './starter.js'

// node dist/catalog/starter-cli.js: categories, colours, sizes and attributes for an empty shop. A second run changes nothing.
try {
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(parseEnv({ ...process.env, LOG_LEVEL: 'silent' })), { logger: false, abortOnError: false })
  try { process.stdout.write((await fillStarterData(app.get(PrismaService), app.get(AuditService))) ? 'starter data written\n' : 'starter data was written before; nothing changed\n') } finally { await app.close() }
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exitCode = 1
}
