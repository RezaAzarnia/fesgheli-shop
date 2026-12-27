import type { StaffActor } from '../access/access.js'
import type { VariantDto } from './products.dto.js'

/** The only place that decides whether a buying price is read at all (D-39): without the right it does not even leave the database. */
export const seesCosts = (me: StaffActor) => me.permissions.has('costs.read')
export const variantSelect = (me: StaffActor) => ({
  id: true, colorId: true, sizeId: true, sku: true, barcode: true, priceIrr: true, compareAtIrr: true, weightG: true, isActive: true, version: true, costIrr: seesCosts(me),
  color: { select: { name: true } }, size: { select: { label: true } },
})
interface Row { id: string; colorId: string; sizeId: string; sku: string; barcode: string | null; priceIrr: bigint; compareAtIrr: bigint | null; costIrr?: bigint | null; weightG: number | null; isActive: boolean; version: number; color: { name: string }; size: { label: string } }

export const text = (n: bigint | null) => n?.toString() ?? null
export const toVariant = ({ color, size, priceIrr, compareAtIrr, costIrr, ...v }: Row): VariantDto => ({
  ...v, colorName: color.name, sizeLabel: size.label, priceIrr: priceIrr.toString(), compareAtIrr: text(compareAtIrr), ...(costIrr === undefined ? {} : { costIrr: text(costIrr) }), barcodeSuspicious: isSuspicious(v.barcode),
})
/** The last digit of an EAN-13 is made from the other twelve. */
export function isSuspicious(barcode: string | null): boolean {
  if (!barcode || !/^\d{13}$/.test(barcode)) return false
  const sum = [...barcode].slice(0, 12).reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 !== Number(barcode[12])
}
