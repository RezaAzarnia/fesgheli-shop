import { z } from 'zod'
import type { PrismaService } from '../infra/prisma.service.js'
import { defineJob } from '../jobs/job.js'
import type { JobQueue } from '../jobs/job-queue.js'
import type { JobContext } from '../jobs/job-worker.js'
import { CART } from './cart.service.js'
import type { PaymentsService } from './payments.service.js'

export const cartsCleanup = defineJob({ name: 'carts.cleanup', payload: z.strictObject({}), afterFailure: 'again', decidedBy: 'settings.write', retryLimit: 3, retryDelaySeconds: 60, timeoutSeconds: 600, schedule: { cron: '45 3 * * *', timeZone: 'Asia/Tehran', payload: {} } })

/** Carts nobody touched for a long time (docs/DATA_RETENTION_POLICY.md), in small steps. */
export async function cleanCarts(db: PrismaService, ctx: Pick<JobContext, 'signal'>, batch = 1_000): Promise<number> {
  const before = (days: number) => new Date(Date.now() - days * 86_400_000)
  let total = 0
  for (let n = batch; n === batch && !ctx.signal.aborted; ) total += n = await db.$executeRaw`DELETE FROM carts WHERE id IN (SELECT id FROM carts WHERE updated_at < ${before(CART.guestDays)} AND (customer_id IS NULL OR updated_at < ${before(CART.customerDays)}) LIMIT ${batch})`
  return total
}

/** Looks after one unpaid order until it is paid, over, or a person has it (ADR 0017, 8). Each look writes the next one down. */
export const ordersSettle = defineJob({ name: 'orders.settle', payload: z.strictObject({ orderId: z.uuid(), turn: z.number().int().min(0).max(1_000) }), afterFailure: 'person', decidedBy: 'orders.cancel', retryLimit: 10, retryDelaySeconds: 30, timeoutSeconds: 120 })

/** A repeat after a crash asks again and finds the next look already written: the id of a job is made from the order and the turn. */
export async function settleOrder(db: PrismaService, pay: PaymentsService, queue: JobQueue, { orderId, turn }: { orderId: string; turn: number }, ctx: Pick<JobContext, 'requestId'>): Promise<void> {
  const next = await pay.settle(orderId)
  if (next) await db.$transaction((tx) => queue.enqueue(tx, ordersSettle, { orderId, turn: turn + 1 }, { requestId: ctx.requestId, dedupeKey: `${orderId}:${turn + 1}`, startAfter: next }))
}
