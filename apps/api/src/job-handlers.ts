import type { INestApplicationContext } from '@nestjs/common'
import { authCleanup, runAuthCleanup } from './auth/cleanup.js'
import { PrismaService } from './infra/prisma.service.js'
import { handler, type JobHandler } from './jobs/job-worker.js'
import { JOBS } from './job-list.js'

export function buildHandlers(app: INestApplicationContext): JobHandler[] {
  const handlers: JobHandler[] = [
    handler(authCleanup, async (_data, ctx) => void (await runAuthCleanup(app.get(PrismaService), ctx))),
  ]
  const missing = JOBS.filter((j) => !handlers.some((h) => h.job === j))
  if (missing.length) throw new Error(`jobs without a handler: ${missing.map((j) => j.name).join(', ')}`)
  return handlers
}
