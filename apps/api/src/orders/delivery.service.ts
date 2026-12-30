import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { normalisePhone } from '../auth/phone.js'
import { stale } from '../catalog/base-lists.js'
import { latinDigits } from '../common/digits.js'
import { AppError } from '../common/problem.js'
import type { CustomerAddress, Prisma, ShippingMethod } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import type { AddressDto, AddressInputDto, ShippingDto, ShippingInputDto, ShippingUpdateDto } from './delivery.dto.js'

export const MAX_ADDRESSES = 20
const invalid = (field: string, code: string) => new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field, code }])
const none = () => new AppError(404, 'NOT_FOUND', 'Not found')
export const addressView = (a: CustomerAddress): AddressDto => ({ id: a.id, title: a.title, recipient: a.recipient, phone: a.phone, province: a.province, city: a.city, street: a.street, postalCode: a.postalCode, note: a.note, lat: a.lat, lng: a.lng, isDefault: a.isDefault })
const shippingView = ({ priceIrr, freeOverIrr, ...m }: ShippingMethod): ShippingDto => ({ ...m, priceIrr: String(priceIrr), freeOverIrr: freeOverIrr === null ? null : String(freeOverIrr) })
/** «نجف آباد», «نجف‌آباد» and «نجفآباد» are one town. */
const place = (s: string) => s.replace(/[\s\u200c]/g, '')

/** Does this way of sending reach the address? */
export const reaches = (m: Pick<ShippingMethod, 'province' | 'city'>, a: Pick<CustomerAddress, 'province' | 'city'>) => (m.province === null || m.province === a.province) && (m.city === null || place(m.city) === place(a.city))
export const shippingPrice = (m: Pick<ShippingMethod, 'priceIrr' | 'freeOverIrr'>, goods: bigint) => (m.freeOverIrr !== null && goods >= m.freeOverIrr ? 0n : m.priceIrr)

@Injectable()
export class DeliveryService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  async addresses(customerId: string): Promise<AddressDto[]> { return (await this.db.customerAddress.findMany({ where: { customerId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }] })).map(addressView) }

  /** The row of the customer is locked: that keeps the limit and the one default true for two requests at once. "id" of somebody else is not found. */
  saveAddress(customerId: string, id: string | null, b: AddressInputDto): Promise<AddressDto> {
    const phone = normalisePhone(b.phone)
    if (!phone) throw invalid('phone', 'NOT_A_MOBILE')
    const points = [b.lat, b.lng].filter((n) => typeof n === 'number').length
    if (points === 1) throw invalid('lat', 'BOTH_OR_NONE')
    const data = { title: b.title, recipient: b.recipient, phone, province: b.province, city: b.city, street: b.street, postalCode: latinDigits(b.postalCode), note: b.note ?? null, lat: b.lat ?? null, lng: b.lng ?? null }
    return this.db.change(async (tx) => {
      await lockCustomer(tx, customerId)
      const all = await tx.customerAddress.findMany({ where: { customerId }, select: { id: true, isDefault: true } }), old = all.find((a) => a.id === id)
      if (id && !old) throw none()
      if (!id && all.length >= MAX_ADDRESSES) throw new AppError(409, 'TOO_MANY_ADDRESSES', 'There are too many addresses')
      const isDefault = Boolean(b.isDefault || old?.isDefault || !all.some((a) => a.isDefault))
      if (isDefault && !old?.isDefault) await tx.customerAddress.updateMany({ where: { customerId, isDefault: true }, data: { isDefault: false } })
      return addressView(id ? await tx.customerAddress.update({ where: { id }, data: { ...data, isDefault } }) : await tx.customerAddress.create({ data: { ...data, customerId, isDefault } }))
    })
  }

  async deleteAddress(customerId: string, id: string): Promise<void> {
    await this.db.change(async (tx) => {
      await lockCustomer(tx, customerId)
      const { count } = await tx.customerAddress.deleteMany({ where: { id, customerId } })
      if (!count) throw none()
      if (await tx.customerAddress.count({ where: { customerId, isDefault: true } })) return
      const next = await tx.customerAddress.findFirst({ where: { customerId }, orderBy: { createdAt: 'desc' }, select: { id: true } })
      if (next) await tx.customerAddress.update({ where: { id: next.id }, data: { isDefault: true } })
    })
  }

  async methods(): Promise<ShippingDto[]> { return (await this.db.shippingMethod.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] })).map(shippingView) }

  saveMethod(me: StaffActor, id: string | null, b: ShippingInputDto | ShippingUpdateDto, info: RequestInfo): Promise<ShippingDto> {
    if (b.city && !b.province) throw invalid('province', 'MISSING')
    const data = { name: b.name, note: b.note ?? null, priceIrr: BigInt(b.priceIrr), freeOverIrr: b.freeOverIrr ? BigInt(b.freeOverIrr) : null, province: b.province ?? null, city: b.city ?? null, sortOrder: b.sortOrder, isActive: b.isActive }
    return this.db.change(async (tx) => {
      if (await tx.shippingMethod.count({ where: { name: b.name, ...(id ? { NOT: { id } } : {}) } })) throw new AppError(409, 'NAME_TAKEN', 'This name is taken')
      const before = id ? await tx.shippingMethod.findUnique({ where: { id } }) : null
      if (id && !before) throw none()
      if (id) { const { count } = await tx.shippingMethod.updateMany({ where: { id, version: (b as ShippingUpdateDto).version }, data: { ...data, version: { increment: 1 } } }); if (!count) throw stale() }
      const row = id ? await tx.shippingMethod.findUniqueOrThrow({ where: { id } }) : await tx.shippingMethod.create({ data })
      await this.audit.staff(tx, me, info, { action: id ? 'shipping.update' : 'shipping.create', entityType: 'shipping_method', entityId: row.id, ...(before ? { before: { ...shippingView(before) } } : {}), after: { ...shippingView(row) } })
      return shippingView(row)
    })
  }
}

/** Always the first lock of anything that concerns a customer's addresses, cart and orders together (ADR 0017, 3). */
export const lockCustomer = (tx: Prisma.TransactionClient, id: string) => tx.$queryRaw`SELECT 1 FROM customers WHERE id = ${id}::uuid FOR NO KEY UPDATE`
