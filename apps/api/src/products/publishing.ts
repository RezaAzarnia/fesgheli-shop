import { AppError } from '../common/problem.js'
import type { Tx } from './products.service.js'

export const productPath = (slug: string) => `/product/${slug}`

/** What a product still needs before customers may see it. Names of fields, so the panel can lead to them. */
export async function missingOf(tx: Tx, id: string): Promise<string[]> {
  const p = await tx.product.findUniqueOrThrow({ where: { id }, select: { primaryCategoryId: true, sizeChecked: true, _count: { select: { media: { where: { asset: { status: 'READY' } } }, variants: { where: { isActive: true } } } } } })
  return [!p.primaryCategoryId && 'primaryCategoryId', !p._count.media && 'media', !p._count.variants && 'variants', !p.sizeChecked && 'sizeChecked'].filter((x): x is string => !!x)
}

/** Called after a change, inside its transaction and under the lock of the product. */
export async function stayComplete(tx: Tx, p: { id: string; status: string }): Promise<void> {
  if (p.status !== 'PUBLISHED') return
  refuse(await missingOf(tx, p.id))
}

/** Before writing what the database itself would refuse for a published product, so that the person learns the reason. */
export function refuse(missing: string[]): void {
  if (missing.length) throw new AppError(409, 'PUBLISHED_INCOMPLETE', 'A published product must stay complete', missing.map((field) => ({ field, code: 'MISSING' })))
}

/** An address that once led to a product belongs to it for ever. "own" is the present address of the product that asks. */
export async function slugIsFree(tx: Tx, slug: string, own?: string): Promise<boolean> {
  const old = await tx.urlRedirect.findUnique({ where: { fromPath: productPath(slug) } })
  return !old || (own !== undefined && old.toPath === productPath(own))
}

/** The old address leads to the new one, and so do all older ones: never a chain, never a circle. */
export async function moveAddress(tx: Tx, from: string, to: string): Promise<void> {
  await tx.urlRedirect.deleteMany({ where: { fromPath: productPath(to) } })
  await tx.urlRedirect.updateMany({ where: { toPath: productPath(from) }, data: { toPath: productPath(to) } })
  await tx.urlRedirect.create({ data: { fromPath: productPath(from), toPath: productPath(to) } })
}
