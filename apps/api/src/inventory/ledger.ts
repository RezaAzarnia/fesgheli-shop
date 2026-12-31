import { createHash } from 'node:crypto'
import { Prisma } from '../generated/prisma/client.js'

export type Reason = 'INITIAL' | 'RECEIPT' | 'ADJUSTMENT' | 'DAMAGE' | 'SALE' | 'RETURN' | 'COUNT'
export interface Movement { variantId: string; delta: number; expectedOnHand?: number | undefined }
export interface Operation { id: string; reason: Reason; note: string | null; staffId: string | null }
export type Refusal = 'UNKNOWN' | 'STOCK_MOVED' | 'ALREADY_COUNTED' | 'NOT_ENOUGH_STOCK' | 'TOO_MANY'
export interface Refused { index: number; variantId: string; code: Refusal }
const MOST = 1_000_000
/** "s" is the stock row. The panel and the shop call the same goods "low". */
export const STATE = Prisma.sql`CASE WHEN s.on_hand - s.reserved <= 0 THEN 'OUT' WHEN s.on_hand - s.reserved <= s.low_stock_threshold THEN 'LOW' ELSE 'IN_STOCK' END`

/** The id of the operation that follows from another one, such as taking it back: always the same for it, so the ledger allows it once. Its version digit differs from every key of a browser. */
export const derivedId = (what: string, id: string) => { const h = createHash('sha256').update(`${what}\n${id}`).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}` }

/** The variants before their stock, as everywhere: a row of the ledger refers to its variant, and waiting for that only later could block two people for good. */
export async function lockStock(tx: Prisma.TransactionClient, ids: string[]): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM product_variants WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR KEY SHARE`
  // A statement of its own: only what is read after the lock is true.
  await tx.$queryRaw`SELECT 1 FROM stock_levels WHERE variant_id = ANY(${ids}::uuid[]) ORDER BY variant_id FOR UPDATE`
}

/**
 * The one way to move goods (ADR 0010). Everything is locked first, in the order of the ids: two operations over the same goods then wait
 * for each other instead of blocking each other. Answers with every line that is not possible; then nothing was written.
 * The caller must have made sure that the operation is new.
 */
export async function moveStock(tx: Prisma.TransactionClient, op: Operation, items: Movement[]): Promise<Refused[]> {
  const ids = items.map((i) => i.variantId)
  await lockStock(tx, ids)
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

export interface Count { variantId: string; counted: number; expectedOnHand: number }
export type CountResult = 'COUNTED' | 'MOVED' | 'RESERVED' | 'UNKNOWN'
/**
 * Sets the stock to what a person counted. A line whose stock is no longer the one that this person saw is left alone, the others are done:
 * the answer has the results in the order of the lines. The caller must have made sure that the operation is new.
 */
export async function countStock(tx: Prisma.TransactionClient, op: Omit<Operation, 'reason'>, lines: Count[]): Promise<CountResult[]> {
  const ids = lines.map((l) => l.variantId)
  await lockStock(tx, ids)
  const by = new Map((await tx.stockLevel.findMany({ where: { variantId: { in: ids } }, select: { variantId: true, onHand: true, reserved: true } })).map((s) => [s.variantId, s]))
  const results = lines.map((l): CountResult => { const s = by.get(l.variantId); return !s ? 'UNKNOWN' : s.onHand !== l.expectedOnHand ? 'MOVED' : l.counted < s.reserved ? 'RESERVED' : 'COUNTED' })
  const done = lines.filter((_, i) => results[i] === 'COUNTED'), different = done.filter((l) => l.counted !== l.expectedOnHand)
  if (different.length && (await moveStock(tx, { ...op, reason: 'COUNT' }, different.map((l) => ({ variantId: l.variantId, delta: l.counted - l.expectedOnHand })))).length) throw new Error('a counted line was refused under its own lock')
  if (done.length) await tx.$executeRaw`UPDATE stock_levels SET counted_at = now() WHERE variant_id = ANY(${done.map((l) => l.variantId)}::uuid[])`
  return results
}
