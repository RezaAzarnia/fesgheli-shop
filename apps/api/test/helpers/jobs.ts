import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { DEAD_LETTER, defineJob, type JobDefinition, JOBS_SCHEMA } from '../../src/jobs/job.js'
import { installJobs } from '../../src/jobs/install.js'
import { asApp } from './app.js'

/** A job type of its own for each test: parallel test files share one database. */
export const labJob = (over: Partial<JobDefinition<{ n: number }>> = {}) => defineJob<{ n: number }>({ name: `lab-${randomUUID()}`, payload: z.strictObject({ n: z.int() }), afterFailure: 'again', decidedBy: 'refunds.approve', retryLimit: 2, retryDelaySeconds: 1, timeoutSeconds: 30, ...over })
export const install = (...jobs: JobDefinition<{ n: number }>[]) => installJobs(process.env.MIGRATE_DATABASE_URL!, jobs as unknown as JobDefinition[])

export interface Row { id: string; state: string; retry_count: number; output: unknown; data: unknown; started_on: Date | null; start_after: Date }
export const rowsOf = (name: string) => asApp(async (c) => (await c.query(`SELECT id, state, retry_count, output, data, started_on, start_after FROM ${JOBS_SCHEMA}.job WHERE name=$1`, [name])).rows as Row[])
export const deadFrom = (name: string) => asApp(async (c) => (await c.query(`SELECT data FROM ${JOBS_SCHEMA}.job WHERE name=$1 AND source_name=$2`, [DEAD_LETTER, name])).rows as { data: unknown }[])

export async function until<T>(fn: () => Promise<T | false | undefined>, ms = 15_000): Promise<T> {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((r) => setTimeout(r, 100))
  }
}
