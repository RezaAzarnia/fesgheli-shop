import { z } from 'zod'
import type { PrismaService } from '../infra/prisma.service.js'
import { defineJob } from '../jobs/job.js'
import type { JobContext } from '../jobs/job-worker.js'
import { KEEP_ENDED_DAYS } from './session-rules.js'

export const authCleanup = defineJob({ name: 'auth.cleanup', payload: z.strictObject({}), afterFailure: 'again', decidedBy: 'settings.write', retryLimit: 3, retryDelaySeconds: 60, timeoutSeconds: 600, schedule: { cron: '30 3 * * *', timeZone: 'Asia/Tehran', payload: {} } })

/** Deletes sessions that ended long ago, in small steps so sign-ins never wait for it. Running twice does no harm. */
export async function runAuthCleanup(db: PrismaService, ctx: Pick<JobContext, 'signal'>, batch = 1_000): Promise<number> {
  const before = new Date(Date.now() - KEEP_ENDED_DAYS * 86_400_000)
  let total = 0
  for (const step of [
    () => db.$executeRaw`DELETE FROM customer_sessions WHERE id IN (SELECT id FROM customer_sessions WHERE least(expires_at, coalesce(revoked_at, expires_at)) < ${before} LIMIT ${batch})`,
    () => db.$executeRaw`DELETE FROM staff_sessions WHERE id IN (SELECT id FROM staff_sessions WHERE least(expires_at, coalesce(revoked_at, expires_at)) < ${before} LIMIT ${batch})`,
  ]) for (let n = batch; n === batch && !ctx.signal.aborted; ) total += n = await step()
  return total
}
