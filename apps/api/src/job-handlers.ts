import type { INestApplicationContext } from '@nestjs/common'
import { authCleanup, runAuthCleanup } from './auth/cleanup.js'
import { PrismaService } from './infra/prisma.service.js'
import { inventoryCheck, runInventoryCheck } from './inventory/inventory-jobs.js'
import { handler, type JobHandler } from './jobs/job-worker.js'
import { JOBS } from './job-list.js'
import { cleanMedia, mediaCleanup, mediaProcess, processMedia } from './media/media-jobs.js'
import { cartsCleanup, cleanCarts, ordersSettle, settleOrder } from './orders/order-jobs.js'
import { PaymentsService } from './orders/payments.service.js'
import { JobQueue } from './jobs/job-queue.js'
import { MEDIA_STORAGE, type MediaStorage } from './media/storage.js'

export function buildHandlers(app: INestApplicationContext): JobHandler[] {
  const storage = () => app.get<MediaStorage | null>(MEDIA_STORAGE)
  const place = () => { const s = storage(); if (!s) throw new Error('no place for pictures is set'); return s }
  const handlers: JobHandler[] = [
    handler(authCleanup, async (_data, ctx) => void (await runAuthCleanup(app.get(PrismaService), ctx))),
    handler(mediaProcess, (d) => processMedia(app.get(PrismaService), place(), d.mediaId)),
    // Without a place for pictures there can be none to clean.
    handler(mediaCleanup, async (_data, ctx) => { const s = storage(); if (s) await cleanMedia(app.get(PrismaService), s, ctx) }),
    handler(cartsCleanup, async (_data, ctx) => void (await cleanCarts(app.get(PrismaService), ctx))),
    handler(ordersSettle, (d, ctx) => settleOrder(app.get(PrismaService), app.get(PaymentsService), app.get(JobQueue), d, ctx)),
    handler(inventoryCheck, () => runInventoryCheck(app.get(PrismaService))),
  ]
  const missing = JOBS.filter((j) => !handlers.some((h) => h.job === j))
  if (missing.length) throw new Error(`jobs without a handler: ${missing.map((j) => j.name).join(', ')}`)
  return handlers
}
