import { Logger } from '@nestjs/common'
import { z } from 'zod'
import type { PrismaService } from '../infra/prisma.service.js'
import { defineJob } from '../jobs/job.js'

/** A difference is never corrected by a program: a person has to find out which number is right. */
export const inventoryCheck = defineJob({ name: 'inventory.check', payload: z.strictObject({}), afterFailure: 'person', decidedBy: 'inventory.adjust', retryLimit: 1, retryDelaySeconds: 60, timeoutSeconds: 600, schedule: { cron: '30 4 * * *', timeZone: 'Asia/Tehran', payload: {} } })

/** One statement, so that a movement in the meantime cannot look like a difference. */
export async function checkLedger(db: PrismaService): Promise<{ variantId: string; onHand: number; ledger: number; last: number }[]> {
  return db.$queryRaw`SELECT s.variant_id AS "variantId", s.on_hand AS "onHand", coalesce(m.total, 0)::int AS ledger, coalesce(m.last, 0)::int AS last
    FROM stock_levels s LEFT JOIN (SELECT variant_id, sum(delta) AS total, (array_agg(balance_after ORDER BY id DESC))[1] AS last FROM inventory_movements GROUP BY variant_id) m ON m.variant_id = s.variant_id
    WHERE s.on_hand <> coalesce(m.total, 0) OR s.on_hand <> coalesce(m.last, 0) ORDER BY s.variant_id`
}
export async function runInventoryCheck(db: PrismaService): Promise<void> {
  const wrong = await checkLedger(db)
  if (!wrong.length) return
  new Logger('Inventory').error({ variants: wrong.length, examples: wrong.slice(0, 20) }, 'ledger and stock differ')
  throw new Error(`ledger and stock differ for ${wrong.length} variant(s)`)
}
