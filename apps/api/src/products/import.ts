import { z } from 'zod'
import type { RequestInfo } from '../access/access.js'
import type { AuditService } from '../audit/audit.service.js'
import type { PrismaService } from '../infra/prisma.service.js'
import type { KeptFile, MediaService } from '../media/media.service.js'
import { PictureError } from '../media/picture.js'
import { lockNames, renewSearch } from '../search/search-text.js'
import { slugIsFree } from './publishing.js'
import { nameForHistory } from './variants.service.js'

const words = (max: number) => z.string().trim().min(1).max(max), toman = z.int().positive().max(10_000_000_000)
/** Categories by address, attributes by code, colours by their colour value, sizes by label. */
const productSchema = z.strictObject({
  slug: z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), name: words(120), subtitle: words(160).nullable(), description: words(5000).nullable(), gender: z.enum(['GIRLS', 'BOYS', 'UNISEX']).nullable(),
  categories: z.array(z.string()).min(1), attributes: z.array(z.string()), priceToman: toman, compareAtToman: toman.nullable(), colors: z.array(z.string()).min(1), sizes: z.array(z.string()).min(1),
  pictures: z.array(z.string().regex(/^[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/)).max(20), // names only: never a path
}).refine((p) => p.compareAtToman === null || p.compareAtToman > p.priceToman, 'the former price must be higher')
export const importFile = z.array(productSchema).min(1).max(5_000).refine((l) => new Set(l.map((p) => p.slug)).size === l.length, 'an address is there twice')
export type ImportProduct = z.infer<typeof productSchema>
export interface ImportReport { created: number; variants: number; pictures: number; existed: string[]; notes: string[] }

const INFO: RequestInfo = { requestId: 'server-command', ip: null, userAgent: null }

/** All of these must be there, visible and only once, or nothing of the product is written. */
function found<T>(what: string, wanted: string[], rows: T[], key: (row: T) => string): T[] {
  return wanted.map((w) => {
    const fits = rows.filter((r) => key(r).toLowerCase() === w.toLowerCase())
    if (fits.length !== 1) throw new Error(`${what} ${w} ${fits.length ? 'fits several entries of the shop' : 'is not in the shop, or hidden'}`)
    return fits[0]!
  })
}

/**
 * Every product as a draft whose size nobody has checked: a person looks at each one before it is sold.
 * A product whose address exists is left exactly as it is, so a second run, or one after an interruption, only adds products that are missing.
 */
export async function importProducts(d: { db: PrismaService; audit: AuditService; media: MediaService }, list: ImportProduct[], picture: (name: string) => Promise<Buffer>): Promise<ImportReport> {
  const r: ImportReport = { created: 0, variants: 0, pictures: 0, existed: [], notes: [] }
  // The last one first: the newest product has the highest number, and the first of the list is the newest.
  for (const p of [...list].reverse()) {
    if ((await d.db.product.count({ where: { slug: p.slug } })) || !(await slugIsFree(d.db, p.slug))) { r.existed.push(p.slug); continue }
    const kept: KeptFile[] = []
    for (const name of p.pictures) {
      try { kept.push(await d.media.keep(await picture(name))) } catch (e) {
        // A second run would not add it, because the product is then there: a wrong folder must stop this, not make goods without pictures.
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new Error(`${p.slug}: there is no picture ${name}`, { cause: e })
        if (!(e instanceof PictureError)) throw e
        r.notes.push(`${p.slug}: picture ${name} was left out (${e.fault})`)
      }
    }
    const made = await d.db.change(async (tx) => {
      const categories = found('category', p.categories, await tx.category.findMany({ where: { slug: { in: p.categories }, isVisible: true } }), (c) => c.slug)
      const attributes = found('attribute', p.attributes, await tx.filterValue.findMany({ where: { code: { in: p.attributes }, isActive: true } }), (f) => f.code)
      const colors = found('colour', p.colors, await tx.color.findMany({ where: { isActive: true } }), (c) => c.hex)
      const systems = await tx.sizeSystem.findMany({ where: { brandId: null, isActive: true, sizes: { some: { label: { in: p.sizes } } } }, include: { sizes: { where: { isActive: true } } } })
      const [system, second] = systems.filter((s) => p.sizes.every((l) => s.sizes.some((x) => x.label === l)))
      if (!system || second) throw new Error(`${second ? 'several size systems hold' : 'no size system holds'} all of ${p.sizes.join(', ')}`)
      const sizes = found('size', p.sizes, system.sizes, (s) => s.label)
      await lockNames(tx, { categoryIds: categories.map((c) => c.id), colorIds: colors.map((c) => c.id), attributeIds: attributes.map((f) => f.id) })
      const { id, number } = await tx.product.create({ data: { slug: p.slug, name: p.name, subtitle: p.subtitle, description: p.description, gender: p.gender, sizeSystemId: system.id, sizeChecked: false }, select: { id: true, number: true } })
      if (!(await slugIsFree(tx, p.slug))) throw new Error('this address has just become the old one of another product')
      await tx.productCategory.createMany({ data: categories.map((c) => ({ productId: id, categoryId: c.id })) })
      await tx.product.update({ where: { id }, data: { primaryCategoryId: categories[0]!.id } })
      await tx.productFilterValue.createMany({ data: attributes.map((f) => ({ productId: id, filterValueId: f.id })) })
      await nameForHistory(tx, null, 'IMPORT')
      const price = { priceIrr: BigInt(p.priceToman) * 10n, compareAtIrr: p.compareAtToman === null ? null : BigInt(p.compareAtToman) * 10n }
      const variants = colors.flatMap((c) => sizes.map((s) => ({ productId: id, colorId: c.id, sizeId: s.id, sizeSystemId: system.id, sku: `FES-${number}-${c.code}-${s.code}`, ...price })))
      await tx.productVariant.createMany({ data: variants })
      await renewSearch(tx, id)
      for (const f of kept) await d.media.record(tx, null, f, INFO)
      await tx.productMedia.createMany({ data: kept.map((f, sortOrder) => ({ productId: id, mediaId: f.id, sortOrder })) })
      await d.audit.staff(tx, null, INFO, { action: 'product.import', entityType: 'product', entityId: id, after: { slug: p.slug, number, skus: variants.map((v) => v.sku), priceIrr: price.priceIrr.toString(), pictures: kept.length } })
      return variants.length
    }).catch((e: unknown) => { throw new Error(`${p.slug}: ${e instanceof Error ? e.message : String(e)}`, { cause: e }) })
    r.created++; r.variants += made; r.pictures += kept.length
  }
  return r
}
