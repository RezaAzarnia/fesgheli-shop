import { createHash } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { AppError } from '../common/problem.js'
import { Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { countStock } from '../inventory/ledger.js'
import { lockVariants, nameForHistory } from '../products/variants.service.js'
import { seesCosts } from '../products/variant-view.js'
import type { ExcelReportDto } from './excel.dto.js'
import { barcodeOf, columnsOf, type FileRow, FOR_THE_EYE, NAMES, type Now, type Plan, planOf, skuOf } from './plan.js'
import { MAX_ROWS, readWorkbook, WorkbookError, writeWorkbook } from './workbook.js'

type Tx = Prisma.TransactionClient
const refusedFile = (code: string) => new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'file', code }])
/** Somebody gave the same barcode to other goods between the reading and the writing. */
const isTaken = (e: unknown) => { const x = e as { code?: string; meta?: unknown }; return x?.code === 'P2010' && /\b23505\b/.test(JSON.stringify(x.meta ?? '')) }
const toman = (rials: bigint | null) => (rials === null ? null : Number(rials / 10n))

/** Rules and faults: docs/modules/excel-and-count.md. */
@Injectable()
export class ExcelService {
  private reading = false
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  async export(me: StaffActor, categoryId: string | undefined): Promise<Buffer> {
    const costs = seesCosts(me), stock = me.permissions.has('inventory.read')
    const rows = await this.db.$queryRaw<{ sku: string; name: string; color: string; size: string; price: bigint; former: bigint | null; cost: bigint | null; barcode: string | null; onHand: number }[]>`
      SELECT v.sku, p.name, c.name AS color, z.label AS size, v.price_irr AS price, v.compare_at_irr AS former, CASE WHEN ${costs} THEN v.cost_irr END AS cost, v.barcode, s.on_hand AS "onHand"
      FROM product_variants v JOIN products p ON p.id = v.product_id JOIN colors c ON c.id = v.color_id JOIN sizes z ON z.id = v.size_id JOIN stock_levels s ON s.variant_id = v.id
      WHERE p.status <> 'ARCHIVED' AND (${categoryId ?? null}::uuid IS NULL OR EXISTS (SELECT 1 FROM product_categories pc JOIN categories k ON k.id = pc.category_id WHERE pc.product_id = p.id AND ${categoryId ?? null}::uuid IN (k.id, k.parent_id)))
      ORDER BY p.number, c.sort_order, z.sort_order, v.sku LIMIT ${MAX_ROWS + 1}`
    if (rows.length > MAX_ROWS) throw new AppError(409, 'TOO_MANY_ROWS', `A file has at most ${MAX_ROWS} rows: choose a category`)
    const [name, color, size] = FOR_THE_EYE
    const columns: [string, number, (r: (typeof rows)[number]) => string | number | null][] = [
      [NAMES.sku, 24, (r) => r.sku], [name, 38, (r) => r.name], [color, 16, (r) => r.color], [size, 14, (r) => r.size], [NAMES.price, 16, (r) => toman(r.price)], [NAMES.former, 20, (r) => toman(r.former)],
      ...(costs ? [[NAMES.cost, 20, (r) => toman(r.cost)] satisfies [string, number, (r: (typeof rows)[number]) => number | null]] : []), [NAMES.barcode, 18, (r) => r.barcode],
      // The first one is empty: only what somebody has counted belongs there.
      ...(stock ? [[NAMES.stock, 20, () => null], [NAMES.stockAtExport, 20, (r) => r.onHand]] satisfies [string, number, (r: (typeof rows)[number]) => number | null][] : []),
    ]
    return writeWorkbook('کالاها', columns.map(([n, width]) => ({ name: n, width })), rows.map((r) => columns.map(([, , value]) => value(r))))
  }

  async check(me: StaffActor, file: Buffer): Promise<ExcelReportDto> {
    const f = await this.read(file)
    return report(f, await this.plan(this.db, me, f))
  }

  /** Reads and checks everything again under the locks. Another mark means another result than the person has seen: then nothing is written. */
  async apply(me: StaffActor, file: Buffer, mark: string, info: RequestInfo, answered: () => boolean): Promise<ExcelReportDto> {
    // Whoever was told that it took too long must not find the prices changed a moment later.
    const inTime = () => { if (answered()) throw new AppError(503, 'REQUEST_TIMEOUT', 'The request took too long') }
    const f = await this.read(file); inTime()
    return this.db.change(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`excel:${mark}`}, 0))` // the same request a second time waits here
      const done = await tx.auditLog.findFirst({ where: { staffId: me.id, action: 'product.excel', entityId: mark }, select: { after: true } })
      if (done && (done.after as { file: string }).file === f.digest) { const { changed, faulty } = done.after as { changed: number; faulty: number }; return { mark, applied: true, repeated: true, rows: f.rows.length, changed, faulty, ignoredColumns: f.ignored, lines: [] } }
      const skus = f.rows.map(skuOf)
      await tx.$queryRaw`SELECT 1 FROM products WHERE id IN (SELECT product_id FROM product_variants WHERE sku = ANY(${skus}::text[])) ORDER BY id FOR SHARE`
      const ids = (await tx.productVariant.findMany({ where: { sku: { in: skus } }, select: { id: true } })).map((v) => v.id)
      await lockVariants(tx, ids)
      await tx.$queryRaw`SELECT 1 FROM stock_levels WHERE variant_id = ANY(${ids}::uuid[]) ORDER BY variant_id FOR UPDATE`
      const plan = await this.plan(tx, me, f)
      if (plan.mark !== mark || !plan.changes.length) return report(f, plan)
      await this.write(tx, me, plan)
      await this.audit.staff(tx, me, info, { action: 'product.excel', entityType: 'product', entityId: mark, after: { file: f.digest, changed: plan.changes.length, faulty: plan.lines.length - plan.changes.length, fields: plan.changes.map((c) => ({ sku: c.now.sku, fields: Object.keys(c.set) })) } }) // no figures: more people read the audit trail
      inTime()
      return { ...report(f, plan), applied: true }
    }, 10_000).catch((e: unknown) => { throw isTaken(e) ? new AppError(409, 'DUPLICATE', 'This name or code is in use', [{ field: 'barcode', code: 'DUPLICATE' }]) : e })
  }

  private async write(tx: Tx, me: StaffActor, { changes, mark }: Plan): Promise<void> {
    const fields = changes.filter(({ set: { stock: _s, ...rest } }) => Object.keys(rest).length)
    if (fields.length) {
      await nameForHistory(tx, me, 'IMPORT')
      const all = fields.map(({ now, set }) => ({ id: now.id, price: set.price ?? now.price, former: set.former === undefined ? now.former : set.former, changesCost: set.cost !== undefined, cost: set.cost ?? null, barcode: set.barcode ?? now.barcode }))
      await tx.$executeRaw`UPDATE product_variants v SET price_irr = n.price, compare_at_irr = n.former, cost_irr = CASE WHEN n.changes_cost THEN n.cost ELSE v.cost_irr END, barcode = n.barcode, version = v.version + 1
        FROM unnest(${all.map((a) => a.id)}::uuid[], ${all.map((a) => a.price)}::bigint[], ${all.map((a) => a.former)}::bigint[], ${all.map((a) => a.changesCost)}::boolean[], ${all.map((a) => a.cost)}::bigint[], ${all.map((a) => a.barcode)}::text[]) n(id, price, former, changes_cost, cost, barcode) WHERE v.id = n.id`
    }
    const counted = changes.flatMap(({ now, set }) => (set.stock ? [{ variantId: now.id, ...set.stock }] : []))
    if (counted.length && (await countStock(tx, { id: mark, note: 'Excel', staffId: me.id }, counted)).some((r) => r !== 'COUNTED')) throw new Error('a planned count was refused under its own lock')
  }

  private async plan(db: Pick<Tx, '$queryRaw'>, me: StaffActor, f: File): Promise<Plan> {
    const costs = seesCosts(me), codes = f.rows.flatMap((r) => (r.cells.barcode === null || r.cells.barcode === undefined ? [] : [barcodeOf(r)]))
    const rows = await db.$queryRaw<Now[]>`
      SELECT v.id, v.product_id AS "productId", v.sku, p.name, p.status = 'ARCHIVED' AS archived, v.price_irr AS price, v.compare_at_irr AS former, CASE WHEN ${costs} THEN v.cost_irr END AS cost, v.barcode, v.version, s.on_hand AS "onHand", s.reserved, s.updated_at AS "stockAt",
        (s.counted_at IS NOT NULL OR EXISTS (SELECT 1 FROM inventory_movements m WHERE m.variant_id = v.id)) AS counted
      FROM product_variants v JOIN products p ON p.id = v.product_id JOIN stock_levels s ON s.variant_id = v.id WHERE v.sku = ANY(${f.rows.map(skuOf)}::text[])`
    const holders = codes.length ? await db.$queryRaw<{ id: string; barcode: string }[]>`SELECT id, barcode FROM product_variants WHERE barcode = ANY(${codes}::text[])` : []
    return planOf(me, f.digest, f.rows, new Map(rows.map((r) => [r.sku, r])), new Map(holders.map((h) => [h.barcode, h.id])))
  }

  /** One at a time: a second one in the same moment would need the same memory again. */
  private async read(file: Buffer): Promise<File> {
    if (this.reading) throw new AppError(503, 'BUSY', 'Another file is being read', undefined, 3)
    this.reading = true
    try { return { digest: createHash('sha256').update(file).digest('hex'), ...columnsOf(await readWorkbook(file)) } } catch (e) { throw e instanceof WorkbookError ? refusedFile(e.fault) : e } finally { this.reading = false }
  }
}
interface File { digest: string; rows: FileRow[]; ignored: string[] }
const report = (f: File, p: Plan): ExcelReportDto => ({ mark: p.mark, applied: false, repeated: false, rows: f.rows.length, changed: p.changes.length, faulty: p.lines.length - p.changes.length, ignoredColumns: f.ignored, lines: p.lines })
