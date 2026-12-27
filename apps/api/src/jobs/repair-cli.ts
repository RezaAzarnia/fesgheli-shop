import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { parseArgs } from 'node:util'
import { AppModule } from '../app.module.js'
import { AuditService } from '../audit/audit.service.js'
import { redactText } from '../common/redact.js'
import { parseEnv } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { JOBS } from '../job-list.js'
import { JobRepair } from './repair.js'

// node dist/jobs/repair-cli.js list
// node dist/jobs/repair-cli.js retry|close <job> <id> --by a@b.example --reason "..." [--checked]
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { by: { type: 'string', default: '' }, reason: { type: 'string', default: '' }, checked: { type: 'boolean', default: false } } })
  const [command = '', job = '', id = ''] = positionals
  if (!['list', 'retry', 'close'].includes(command)) throw new Error('say what to do: list, retry or close')
  const env = parseEnv({ ...process.env, LOG_LEVEL: 'silent' })
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(env), { logger: false, abortOnError: false })
  try {
    const repair = new JobRepair(app.get(PrismaService), env.DATABASE_URL, app.get(AuditService), JOBS)
    if (command === 'list') {
      const list = await repair.list()
      process.stdout.write(list.length ? `${list.map((j) => `${j.name}  ${j.id}  ${j.state} ${j.failedAt.toISOString()}  attempts: ${j.attempts}  ${j.requestId ?? ''}\n    ${redactText(j.error ?? '')}`).join('\n')}\n` : 'no job waits for a person\n')
    } else {
      await repair[command as 'retry' | 'close']({ job, id, by: values.by, reason: values.reason, checked: values.checked })
      process.stdout.write(`${command}: ${job} ${id}\n`)
    }
  } finally { await app.close() }
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exitCode = 1
}
