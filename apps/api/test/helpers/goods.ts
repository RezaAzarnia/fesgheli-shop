import { randomBytes, randomUUID } from 'node:crypto'
import type { PrismaService } from '../../src/infra/prisma.service.js'
import { renewSearch } from '../../src/search/search-text.js'

export interface TestGoods { productId: string; slug: string; name: string; variants: { id: string; sku: string }[] }
const uid = () => randomBytes(4).toString('hex')

/** A published product with one variant for each entry, straight into the database. Nothing of another test is touched. */
export async function putGoods(db: PrismaService, variants: { price?: number; former?: number; cost?: number; onHand?: number }[], o: { status?: string } = {}): Promise<TestGoods> {
  const u = uid(), slug = `g-${u}`, name = `کالای آزمون ${u}`
  return db.$transaction(async (tx) => {
    const system = await tx.sizeSystem.create({ data: { name: `نظام ${u}`, kind: 'TEXT', sortOrder: 0 } })
    const color = await tx.color.create({ data: { code: u.slice(0, 6).toUpperCase(), name: `رنگ ${u}`, hex: '#AABBCC', family: 'سبز', sortOrder: 0 } })
    const p = await tx.product.create({ data: { slug, name, sizeSystemId: system.id, } })
    const c = await tx.category.create({ data: { slug: `c-${u}`, name: `دسته ${u}`, sortOrder: 0 } }); await tx.productCategory.create({ data: { productId: p.id, categoryId: c.id } })
    const m = await tx.mediaAsset.create({ data: { status: 'READY', mime: 'image/webp', bytes: 1, width: 800, height: 1000, widths: [320, 640] } }); await tx.productMedia.create({ data: { productId: p.id, mediaId: m.id, sortOrder: 0 } })
    const out: TestGoods['variants'] = []
    for (const [i, v] of variants.entries()) {
      const size = await tx.size.create({ data: { systemId: system.id, code: `S${i}`, label: `سایز ${i}`, sortOrder: i } })
      const row = await tx.productVariant.create({ data: { productId: p.id, sizeSystemId: system.id, colorId: color.id, sizeId: size.id, sku: `T-${u.toUpperCase()}-${i}`, priceIrr: BigInt(v.price ?? 1_000_000), compareAtIrr: v.former ? BigInt(v.former) : null, costIrr: v.cost ? BigInt(v.cost) : null } })
      if (v.onHand) await tx.$executeRaw`INSERT INTO inventory_movements (variant_id, delta, reason, operation_id) VALUES (${row.id}::uuid, ${v.onHand}, 'INITIAL', ${randomUUID()}::uuid)`
      out.push({ id: row.id, sku: row.sku })
    }
    await tx.product.update({ where: { id: p.id }, data: { primaryCategoryId: c.id, status: o.status ?? 'PUBLISHED', publishedAt: new Date() } }); await renewSearch(tx, p.id)
    return { productId: p.id, slug, name, variants: out }
  })
}
