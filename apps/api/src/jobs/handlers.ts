import type { INestApplicationContext } from '@nestjs/common'
import type { JobHandler } from './job-worker.js'
import { JOBS } from './registry.js'

export function buildHandlers(_app: INestApplicationContext): JobHandler[] {
  const handlers: JobHandler[] = []
  const missing = JOBS.filter((j) => !handlers.some((h) => h.job === j))
  if (missing.length) throw new Error(`jobs without a handler: ${missing.map((j) => j.name).join(', ')}`)
  return handlers
}
