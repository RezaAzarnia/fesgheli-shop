import { Prisma } from '../generated/prisma/client.js'

export type Reason = 'INITIAL' | 'RECEIPT' | 'ADJUSTMENT' | 'DAMAGE' | 'SALE' | 'RETURN' | 'COUNT'
export interface Movement { variantId: string; delta: number; expectedOnHand?: number | undefined }
export interface Operation { id: string; reason: Reason; note: string | null; staffId: string | null }
export type Refusal = 'UNKNOWN' | 'STOCK_MOVED' | 'ALREADY_COUNTED' | 'NOT_ENOUGH_STOCK' | 'TOO_MANY'
export interface Refused { index: number; variantId: string; code: Refusal }
const MOST = 1_000_000
/** "s" is the stock row. The panel and the shop call the same goods "low". */
export const STATE = Prisma.sql`CASE WHEN s.on_hand - s.reserved <= 0 THEN 'OUT' WHEN s.on_hand - s.reserved <= s.low_stock_threshold THEN 'LOW' ELSE 'IN_STOCK' END`

/**
 * The one way to move goods (ADR 0010). Everything is locked first, in the order of the ids: two operations over the same goods then wait
 * for each other instead of blocking each other. Answers with every line that is not possible; then nothing was written.
 * The caller must have made sure that the operation is new.
 */
export async function moveStock(tx: Prisma.TransactionClient, op: Operation, items: Movement[]): Promise<Refused[]> {
  const ids = items.map((i) => i.variantId)
  // A statement of its own: only what is read after the lock is true.
  await tx.$queryRaw`SELECT 1 FROM stock_levels WHERE variant_id = ANY(${ids}::uuid[]) ORDER BY variant_id FOR UPDATE`
  const rows = await tx.$queryRaw<{ id: string; onHand: number; reserved: number; moved: boolean }[]>`
    SELECT variant_id AS id, on_hand AS "onHand", reserved, EXISTS (SELECT 1 FROM inventory_movements m WHERE m.variant_id = s.variant_id) AS moved FROM stock_levels s WHERE variant_id = ANY(${ids}::uuid[])`
  const by = new Map(rows.map((r) => [r.id, r]))
  const refused = items.flatMap((i, index): Refused[] => {
    const s = by.get(i.variantId), code: Refusal | null = !s ? 'UNKNOWN' : i.expectedOnHand !== undefined && i.expectedOnHand !== s.onHand ? 'STOCK_MOVED' : op.reason === 'INITIAL' && s.moved ? 'ALREADY_COUNTED'
      : s.onHand + i.delta < s.reserved ? 'NOT_ENOUGH_STOCK' : s.onHand + i.delta > MOST ? 'TOO_MANY' : null
    return code ? [{ index, variantId: i.variantId, code }] : []
  })
  if (refused.length) return refused
  await tx.$executeRaw`INSERT INTO inventory_movements (variant_id, delta, reason, operation_id, note, staff_id)
    SELECT n.id, n.delta, ${op.reason}, ${op.id}::uuid, ${op.note}, ${op.staffId}::uuid FROM unnest(${ids}::uuid[], ${items.map((i) => i.delta)}::int[]) n(id, delta) ORDER BY n.id`
  return []
}
