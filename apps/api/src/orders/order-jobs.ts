import { z } from 'zod'
import type { PrismaService } from '../infra/prisma.service.js'
import { defineJob } from '../jobs/job.js'
import type { JobContext } from '../jobs/job-worker.js'
import { CART } from './cart.service.js'

export const cartsCleanup = defineJob({ name: 'carts.cleanup', payload: z.strictObject({}), afterFailure: 'again', decidedBy: 'settings.write', retryLimit: 3, retryDelaySeconds: 60, timeoutSeconds: 600, schedule: { cron: '45 3 * * *', timeZone: 'Asia/Tehran', payload: {} } })

/** Carts nobody touched for a long time (docs/DATA_RETENTION_POLICY.md), in small steps. */
export async function cleanCarts(db: PrismaService, ctx: Pick<JobContext, 'signal'>, batch = 1_000): Promise<number> {
  const before = (days: number) => new Date(Date.now() - days * 86_400_000)
  let total = 0
  for (let n = batch; n === batch && !ctx.signal.aborted; ) total += n = await db.$executeRaw`DELETE FROM carts WHERE id IN (SELECT id FROM carts WHERE updated_at < ${before(CART.guestDays)} AND (customer_id IS NULL OR updated_at < ${before(CART.customerDays)}) LIMIT ${batch})`
  return total
}
