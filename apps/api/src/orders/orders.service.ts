import { randomUUID } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { maskPhone, normalisePhone } from '../auth/phone.js'
import { stale } from '../catalog/base-lists.js'
import { AppError } from '../common/problem.js'
import { sha256 } from '../common/tokens.js'
import type { Order, OrderItem, Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { lockStock } from '../inventory/ledger.js'
import { JobQueue } from '../jobs/job-queue.js'
import { CartService, readLines, stateOf, sums } from './cart.service.js'
import { lockCustomer, reaches, shippingPrice } from './delivery.service.js'
import { computeCouponDiscount, splitDiscount } from './discount.js'
import { ordersSettle } from './order-jobs.js'
import type { AdminOrderDto, AdminOrderPageDto, AdminOrdersQueryDto, CheckoutDto, CheckoutQueryDto, OrderAcceptDto, OrderCancelDto, OrderCardDto, OrderDto, OrderItemDto, OrderPageDto, OrdersQueryDto, OrderState, OrderStepDto, PlacedDto, PlaceOrderDto, ShipToDto } from './orders.dto.js'
import { invalidState, lockOrder, newAttempt, PaymentsService, REVIEW_AFTER_MS, step } from './payments.service.js'

/** D-08. */
export const HOLD_MS = 15 * 60_000
export const MAX_UNPAID = 3
/** Where the looks after a cancelling by the staff begin: far behind those of the order itself, and 50 further for each cancelling, so that all have their own ids. A chain has about 25. */
const AFTER_CANCEL = 500, NEXT_CANCEL = 50
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const none = () => new AppError(404, 'NOT_FOUND', 'Not found')
const refuse = (code: string, title: string, errors?: { field: string; code: string }[], extra?: Record<string, string | number>) => new AppError(409, code, title, errors, undefined, extra)
const closed = () => refuse('CHECKOUT_CLOSED', 'Nothing can be ordered at the moment')
const page = (q: { page?: number; pageSize?: number }, size: number) => ({ take: q.pageSize ?? size, skip: ((q.page ?? 1) - 1) * (q.pageSize ?? size) })
const WITH = { items: { orderBy: { position: 'asc' }, include: { product: { select: { slug: true, status: true } } } } } satisfies Prisma.OrderInclude
type Item = OrderItem & { product: { slug: string; status: string } }
type Pictures = Awaited<ReturnType<CartService['pictures']>>

const USED_COUPON_STATUSES = ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'PAYMENT_REVIEW']
const EMPTY_SHIP_TO: ShipToDto = { recipient: 'فروش حضوری', phone: '', province: '', city: '', street: '', postalCode: '', note: null, lat: null, lng: null }
const shipToOf = (raw: Prisma.JsonValue | null): ShipToDto => (raw ? (raw as unknown as ShipToDto) : EMPTY_SHIP_TO)
const cleanCoupon = (code: string | undefined): string | null => { const c = code?.trim().toUpperCase(); return c && /^[A-Z0-9_-]{3,32}$/.test(c) ? c : null }

@Injectable()
export class OrdersService {
  constructor(private readonly db: PrismaService, private readonly cart: CartService, private readonly pay: PaymentsService, private readonly queue: JobQueue, private readonly audit: AuditService) {}

  private async evaluateCoupon(tx: Prisma.TransactionClient | PrismaService, code: string | null, customerId: string, goodsIrr: bigint, lock = false): Promise<{ id: string | null; code: string | null; discountIrr: bigint; error: string | null }> {
    if (!code) return { id: null, code: null, discountIrr: 0n, error: null }
    if (lock) await tx.$queryRaw`SELECT 1 FROM coupons WHERE code = ${code} FOR UPDATE`
    const c = await tx.coupon.findUnique({ where: { code } })
    const now = new Date()
    if (!c || !c.isActive || c.startsAt > now || c.endsAt < now) return { id: null, code, discountIrr: 0n, error: 'COUPON_INVALID' }
    if (goodsIrr < c.minGoodsIrr) return { id: null, code, discountIrr: 0n, error: 'COUPON_MIN_NOT_MET' }
    if (c.maxUses !== null) {
      const used = await tx.order.count({ where: { couponId: c.id, status: { in: USED_COUPON_STATUSES } } })
      if (used >= c.maxUses) return { id: null, code, discountIrr: 0n, error: 'COUPON_EXHAUSTED' }
    }
    if (c.maxUsesPerCustomer !== null) {
      const used = await tx.order.count({ where: { couponId: c.id, customerId, status: { in: USED_COUPON_STATUSES } } })
      if (used >= c.maxUsesPerCustomer) return { id: null, code, discountIrr: 0n, error: 'COUPON_LIMIT_REACHED' }
    }
    const discountIrr = computeCouponDiscount(c, goodsIrr)
    if (discountIrr <= 0n) return { id: null, code, discountIrr: 0n, error: 'COUPON_NOT_APPLICABLE' }
    return { id: c.id, code: c.code, discountIrr, error: null }
  }

  /** What the customer sees before ordering. Nothing is held back by it. */
  async checkout(customerId: string, q: CheckoutQueryDto): Promise<CheckoutDto> {
    const own = await this.db.cart.findUnique({ where: { customerId }, select: { id: true } }), lines = own ? await readLines(this.db, own.id) : [], { total } = sums(lines)
    const [all, address] = await Promise.all([this.db.shippingMethod.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }), q.addressId ? this.db.customerAddress.findFirst({ where: { id: q.addressId, customerId } }) : null])
    if (q.addressId && !address) throw none()
    const coupon = await this.evaluateCoupon(this.db, cleanCoupon(q.couponCode), customerId, total, false)
    const afterCoupon = total - coupon.discountIrr
    const place = address ?? (q.province ? { province: q.province, city: q.city ?? '' } : null), fit = place ? all.filter((m) => reaches(m, place)) : [], chosen = fit.find((m) => m.id === q.methodId), shipping = chosen ? shippingPrice(chosen, afterCoupon) : null
    return {
      open: this.pay.gateway !== null && all.length > 0, provider: this.pay.gateway?.name ?? null, cart: await this.cart.view(lines),
      methods: fit.map((m) => ({ id: m.id, name: m.name, note: m.note, priceIrr: String(shippingPrice(m, afterCoupon)), freeOverIrr: m.freeOverIrr === null ? null : String(m.freeOverIrr) })),
      shippingIrr: shipping === null ? null : String(shipping), totalIrr: shipping === null ? null : String(afterCoupon + shipping),
      couponCode: coupon.code, couponDiscountIrr: String(coupon.discountIrr), couponError: coupon.error,
    }
  }

  /**
   * One transaction: the order, its copies, the held goods, the attempt to pay and the job that looks after it exist together or not at all.
   * Order of locks: customer, cart, stock. The key is looked for before the cart, because a repeated request finds the cart empty.
   */
  async place(customerId: string, key: string | undefined, b: PlaceOrderDto, info: RequestInfo): Promise<PlacedDto> {
    if (!key || !UUID.test(key)) throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'Idempotency-Key', code: key ? 'UUID' : 'MISSING' }])
    const gateway = this.pay.gateway, askedCoupon = cleanCoupon(b.couponCode), requestHash = sha256(JSON.stringify([b.addressId, b.methodId, b.expectedTotalIrr, askedCoupon]))
    const order = await this.db.change(async (tx) => {
      await lockCustomer(tx, customerId)
      const old = await tx.order.findUnique({ where: { customerId_idempotencyKey: { customerId, idempotencyKey: key.toLowerCase() } }, select: { id: true, number: true, requestHash: true } })
      if (old) { if (!Buffer.from(requestHash).equals(old.requestHash)) throw refuse('KEY_REUSED', 'This Idempotency-Key belongs to another request'); return { ...old, isNew: false } }
      if (!gateway) throw closed()
      if ((await tx.order.count({ where: { customerId, status: 'PENDING_PAYMENT' } })) >= MAX_UNPAID) throw refuse('TOO_MANY_UNPAID', 'There are unpaid orders')
      const [cart] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM carts WHERE customer_id = ${customerId}::uuid FOR UPDATE`
      const wanted = cart ? await tx.cartItem.findMany({ where: { cartId: cart.id }, select: { variantId: true } }) : []
      if (!cart || !wanted.length) throw refuse('CART_EMPTY', 'The cart is empty')
      await lockStock(tx, wanted.map((i) => i.variantId))
      const lines = await readLines(tx, cart.id) // after the lock: only now is what it says true until the end
      const bad = lines.flatMap((l) => { const s = stateOf(l); return s === 'OK' ? [] : [{ field: l.variantId, code: s }] })
      if (bad.length) throw refuse(bad.every((x) => x.code === 'GONE') ? 'NOT_FOR_SALE' : 'OUT_OF_STOCK', 'Some goods cannot be ordered any more', bad)
      const a = await tx.customerAddress.findFirst({ where: { id: b.addressId, customerId } }); if (!a) throw none()
      const m = await tx.shippingMethod.findFirst({ where: { id: b.methodId, isActive: true } }); if (!m || !reaches(m, a)) throw refuse('METHOD_UNAVAILABLE', 'This way of sending is not available for the address')
      const { gross, discount, total: goods } = sums(lines)
      const coupon = await this.evaluateCoupon(tx, askedCoupon, customerId, goods, true)
      if (b.couponCode && coupon.error) throw refuse(coupon.error, 'This coupon cannot be used')
      const afterCoupon = goods - coupon.discountIrr, shipping = shippingPrice(m, afterCoupon), total = afterCoupon + shipping
      if (String(total) !== b.expectedTotalIrr) throw refuse('PRICE_CHANGED', 'The total has changed', undefined, { totalIrr: String(total) })
      const shares = splitDiscount(lines.map((l) => l.price * BigInt(l.qty)), coupon.discountIrr)
      const placedAt = new Date(), shipTo: ShipToDto = { recipient: a.recipient, phone: a.phone, province: a.province, city: a.city, street: a.street, postalCode: a.postalCode, note: a.note, lat: a.lat, lng: a.lng }, id = randomUUID()
      const [o] = await tx.$queryRaw<{ number: string }[]>`INSERT INTO orders (id, channel, customer_id, idempotency_key, request_hash, items_gross_irr, product_discount_irr, order_discount_irr, coupon_id, shipping_irr, total_irr, ship_to, shipping_method_id, shipping_name, terms_accepted_at, placed_at, expires_at)
        VALUES (${id}::uuid, 'ONLINE', ${customerId}::uuid, ${key}::uuid, ${requestHash}, ${gross}, ${discount}, ${coupon.discountIrr}, ${coupon.id}::uuid, ${shipping}, ${total}, ${JSON.stringify(shipTo)}::jsonb, ${m.id}::uuid, ${m.name}, ${placedAt}, ${placedAt}, ${new Date(placedAt.getTime() + HOLD_MS)}) RETURNING number`
      await tx.orderItem.createMany({ data: lines.map((l, position) => ({ orderId: id, variantId: l.variantId, position, productId: l.productId, colorId: l.colorId, sku: l.sku, name: l.name, colorName: l.colorName, sizeLabel: l.sizeLabel, qty: l.qty, unitGrossIrr: l.former ?? l.price, unitPriceIrr: l.price, orderDiscountShareIrr: shares[position]!, lineTotalIrr: l.price * BigInt(l.qty), unitCostIrr: l.cost })) })
      await tx.$executeRaw`INSERT INTO stock_reservations (order_id, variant_id, qty) SELECT ${id}::uuid, variant_id, qty FROM cart_items WHERE cart_id = ${cart.id}::uuid ORDER BY variant_id`
      await tx.$executeRaw`INSERT INTO order_status_history (order_id, to_status, actor) VALUES (${id}::uuid, 'PENDING_PAYMENT', 'CUSTOMER')`
      await newAttempt(tx, { id, totalIrr: total }, gateway.name)
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } })
      await this.queue.enqueue(tx, ordersSettle, { orderId: id, turn: 0 }, { requestId: info.requestId, dedupeKey: `${id}:0`, startAfter: new Date(placedAt.getTime() + 5 * 60_000) })
      return { id, number: o!.number, isNew: true }
    }, 8_000)
    // Outside the transaction. A repeated request comes here too: it gets the same payment page, or none if the order is paid or over.
    try { return { number: order.number, payUrl: await this.pay.payUrl(order.id) } } catch (e) { if (!order.isNew && e instanceof AppError) return { number: order.number, payUrl: null }; throw e }
  }

  async mine(customerId: string, q: OrdersQueryDto): Promise<OrderPageDto> {
    const where = { customerId }, [total, rows] = await Promise.all([this.db.order.count({ where }), this.db.order.findMany({ where, orderBy: { placedAt: 'desc' }, ...page(q, 20), include: WITH })])
    const pictures = await this.cart.pictures(rows.flatMap((r) => r.items))
    return { total, items: rows.map((r) => this.card(r, pictures)) }
  }

  async one(customerId: string, number: string): Promise<OrderDto> {
    const o = await this.db.order.findFirst({ where: { number, customerId }, include: { ...WITH, history: { orderBy: { id: 'asc' } }, payments: { where: { status: { in: ['SUCCEEDED', 'REDIRECTED'] } } } } }); if (!o) throw none()
    const unpaid = o.status === 'PENDING_PAYMENT', inTime = o.expiresAt > new Date(), p = o.payments.find((x) => x.status === 'SUCCEEDED')
    // After the time an open attempt is not "unpaid": its last answer is still to come, and nobody may be told to buy again.
    const open = o.payments.filter((x) => x.status === 'REDIRECTED'), awaiting = open.some((x) => x.lastAnswer === 'UNKNOWN' || !inTime)
    return {
      ...this.card(o, await this.cart.pictures(o.items)), itemsGrossIrr: String(o.itemsGrossIrr), discountIrr: String(o.productDiscountIrr), orderDiscountIrr: String(o.orderDiscountIrr), shippingIrr: String(o.shippingIrr), shippingName: o.shippingName ?? 'فروش حضوری', refundDueIrr: String(o.refundDueIrr), refundedIrr: String(o.refundedIrr),
      payUntil: o.expiresAt, canPay: unpaid && inTime && this.pay.gateway !== null, awaiting, payOpen: unpaid && inTime && open.some((x) => x.lastAnswer !== 'UNKNOWN'), canCancel: unpaid,
      payment: p ? { provider: p.provider, reference: p.reference, maskedPan: p.maskedPan, paidAt: p.endedAt } : null, steps: o.history.map((h) => ({ status: h.toStatus as OrderState, at: h.createdAt })),
    }
  }

  /** After the customer comes back from the gateway, or whenever the page is opened: asks the gateway and shows what is true now. */
  async checkMine(customerId: string, number: string): Promise<OrderDto> { await this.pay.check(await this.idOf(customerId, number)); return this.one(customerId, number) }
  async payMine(customerId: string, number: string): Promise<PlacedDto> { return { number, payUrl: await this.pay.payUrl(await this.idOf(customerId, number)) } }

  async cancelMine(customerId: string, number: string): Promise<OrderDto> {
    const id = await this.idOf(customerId, number), { unknown } = await this.pay.check(id)
    await this.db.change(async (tx) => {
      const o = await lockOrder(tx, id)
      if (o.status === 'CANCELLED') return // the second press of the button
      if (o.status !== 'PENDING_PAYMENT') throw invalidState()
      if (unknown) throw refuse('PAYMENT_UNKNOWN', 'It is not known yet whether this order was paid')
      await this.pay.release(tx, o, 'CANCELLED', { kind: 'CUSTOMER' })
    })
    return this.one(customerId, number)
  }

  private async idOf(customerId: string, number: string): Promise<string> { const o = await this.db.order.findFirst({ where: { number, customerId }, select: { id: true } }); if (!o) throw none(); return o.id }

  // ───── staff ─────

  async list(me: StaffActor, q: AdminOrdersQueryDto): Promise<AdminOrderPageDto> {
    const pii = me.permissions.has('customers.pii'), phone = pii && q.q ? normalisePhone(q.q) : null
    const where: Prisma.OrderWhereInput = { ...(q.status ? { status: q.status } : {}), ...(q.owed ? { refundDueIrr: { gt: 0 } } : {}), ...(q.q ? { OR: [{ number: { contains: q.q.toUpperCase() } }, { shipTo: { path: ['recipient'], string_contains: q.q } }, ...(phone ? [{ shipTo: { path: ['phone'], equals: phone } }, { customer: { phone } }] : [])] } : {}) }
    const [total, rows, counts] = await Promise.all([
      this.db.order.count({ where }), this.db.order.findMany({ where, orderBy: [{ placedAt: 'desc' }, { number: 'desc' }], ...page(q, 25), include: { items: { select: { qty: true } } } }), this.db.order.groupBy({ by: ['status'], _count: true }),
    ])
    return { total, items: rows.map((r) => this.row(r, r.items, pii)), counts: counts.map((c) => ({ status: c.status as OrderState, count: c._count })) }
  }

  async detail(me: StaffActor, id: string): Promise<AdminOrderDto> {
    const o = await this.db.order.findUnique({ where: { id }, include: { ...WITH, history: { orderBy: { id: 'asc' }, include: { staff: { select: { fullName: true } } } }, payments: { orderBy: { createdAt: 'asc' } } } }); if (!o) throw none()
    const pii = me.permissions.has('customers.pii'), pictures = await this.cart.pictures(o.items), to = shipToOf(o.shipTo)
    return {
      ...this.row(o, o.items, pii), version: o.version, channel: o.channel, shipTo: pii ? to : { ...to, phone: maskPhone(to.phone), street: '***', postalCode: '***', note: null, lat: null, lng: null }, items: o.items.map((i) => ({ ...this.item(i, pictures), sku: i.sku })),
      itemsGrossIrr: String(o.itemsGrossIrr), discountIrr: String(o.productDiscountIrr), orderDiscountIrr: String(o.orderDiscountIrr), refundedIrr: String(o.refundedIrr), shippingIrr: String(o.shippingIrr), shippingName: o.shippingName ?? 'فروش حضوری', receivedIrr: String(o.receivedIrr), payUntil: o.expiresAt, paidAt: o.paidAt, trackingCode: o.trackingCode,
      steps: o.history.map((h) => ({ status: h.toStatus as OrderState, at: h.createdAt, actor: h.actor, staffName: h.staff?.fullName ?? null, note: h.note })),
      payments: me.permissions.has('payments.read') ? o.payments.map((p) => ({ id: p.id, provider: p.provider, status: p.status, endedByUs: p.endedByUs, amountIrr: String(p.amountIrr), receivedIrr: p.receivedIrr === null ? null : String(p.receivedIrr), reference: p.reference, maskedPan: p.maskedPan, lastAnswer: p.lastAnswer, askedAt: p.askedAt, createdAt: p.createdAt })) : null,
    }
  }

  /** Forward only, one step at a time. SHIPPED once more only writes the tracking code. */
  async advance(me: StaffActor, id: string, b: OrderStepDto, info: RequestInfo): Promise<AdminOrderDto> {
    if (b.trackingCode && b.to !== 'SHIPPED') throw new AppError(422, 'VALIDATION_FAILED', 'Some fields are not valid', [{ field: 'trackingCode', code: 'ONLY_WITH_SHIPPED' }])
    await this.asStaff(me, id, b.version, async (tx, o) => {
      const code = b.trackingCode ?? null, before = { status: o.status, trackingCode: o.trackingCode }
      if (b.to === 'SHIPPED' && o.status === 'SHIPPED') await tx.order.update({ where: { id }, data: { trackingCode: code, version: { increment: 1 } }, select: { id: true } })
      else {
        if (({ PROCESSING: 'PAID', SHIPPED: 'PROCESSING', DELIVERED: 'SHIPPED' } as const)[b.to] !== o.status) throw invalidState()
        await step(tx, o, b.to, { kind: 'STAFF', staffId: me.id }, b.to === 'SHIPPED' ? { shippedAt: new Date(), trackingCode: code } : b.to === 'DELIVERED' ? { deliveredAt: new Date() } : {})
      }
      await this.audit.staff(tx, me, info, { action: 'order.step', entityType: 'order', entityId: id, before, after: { status: b.to, trackingCode: b.to === 'SHIPPED' ? code : o.trackingCode } })
    })
    return this.detail(me, id)
  }

  async cancel(me: StaffActor, id: string, b: OrderCancelDto, info: RequestInfo): Promise<AdminOrderDto> {
    const was = await this.db.order.findUnique({ where: { id }, select: { version: true } }); if (!was) throw none()
    if (was.version !== b.version) throw stale()
    const asked = await this.pay.check(id), unknown = asked.unknown || asked.endedUnknown // here silence about an ended attempt counts too: the person must say that they decide without an answer
    await this.asStaff(me, id, b.version, async (tx, o) => {
      const by = { kind: 'STAFF' as const, staffId: me.id, note: b.reason }
      if (o.status === 'PAID' || o.status === 'PROCESSING') await this.pay.takeBack(tx, o, by)
      else if (o.status === 'PENDING_PAYMENT' || o.status === 'PAYMENT_REVIEW') {
        if (unknown && !b.withoutAnswer) throw refuse('PAYMENT_UNKNOWN', 'It is not known yet whether this order was paid')
        const turn = AFTER_CANCEL + NEXT_CANCEL * Math.min(9, await tx.orderStatusHistory.count({ where: { orderId: id, toStatus: 'CANCELLED' } }))
        await this.pay.release(tx, o, 'CANCELLED', by, { refundDueIrr: o.receivedIrr })
        // The looks of the job may be over by now. Money that comes after this decision must still be found.
        await this.queue.enqueue(tx, ordersSettle, { orderId: id, turn }, { requestId: info.requestId, dedupeKey: `${id}:${turn}`, startAfter: new Date(Date.now() + REVIEW_AFTER_MS) })
      } else throw invalidState()
      await this.audit.staff(tx, me, info, { action: 'order.cancel', entityType: 'order', entityId: id, before: { status: o.status }, after: { status: 'CANCELLED', refundDueIrr: String(o.receivedIrr), withoutAnswer: unknown }, reason: b.reason })
    })
    return this.detail(me, id)
  }

  /** Money that came late for goods that are still there. */
  async accept(me: StaffActor, id: string, b: OrderAcceptDto, info: RequestInfo): Promise<AdminOrderDto> {
    await this.asStaff(me, id, b.version, async (tx, o) => {
      if (o.status !== 'PAYMENT_REVIEW' || !(await tx.paymentAttempt.count({ where: { orderId: id, status: 'SUCCEEDED' } }))) throw invalidState()
      if (!(await this.pay.sell(tx, o, { kind: 'STAFF', staffId: me.id }))) throw refuse('OUT_OF_STOCK', 'There are not enough goods')
      await this.audit.staff(tx, me, info, { action: 'order.accept', entityType: 'order', entityId: id, before: { status: o.status }, after: { status: 'PAID' } })
    })
    return this.detail(me, id)
  }

  async recheck(me: StaffActor, id: string): Promise<AdminOrderDto> { if (!(await this.db.order.count({ where: { id } }))) throw none(); await this.pay.check(id); return this.detail(me, id) }

  private asStaff(me: StaffActor, id: string, version: number, work: (tx: Prisma.TransactionClient, o: Order) => Promise<void>): Promise<void> {
    return this.db.change(async (tx) => { if (!(await tx.order.count({ where: { id } }))) throw none(); const o = await lockOrder(tx, id); if (o.version !== version) throw stale(); await work(tx, o) })
  }

  private row(o: Order, items: { qty: number }[], pii: boolean) {
    const to = shipToOf(o.shipTo)
    return { id: o.id, number: o.number, status: o.status as OrderState, placedAt: o.placedAt, recipient: to.recipient, phone: to.phone ? (pii ? to.phone : maskPhone(to.phone)) : '', city: to.city, count: items.reduce((n, i) => n + i.qty, 0), totalIrr: String(o.totalIrr), refundDueIrr: String(o.refundDueIrr) }
  }
  private card(o: Order & { items: Item[] }, pictures: Pictures): OrderCardDto {
    return { number: o.number, status: o.status as OrderState, placedAt: o.placedAt, count: o.items.reduce((n, i) => n + i.qty, 0), totalIrr: String(o.totalIrr), trackingCode: o.trackingCode, items: o.items.map((i) => this.item(i, pictures)), shipTo: shipToOf(o.shipTo) }
  }
  private item(i: Item, pictures: Pictures): OrderItemDto {
    return { variantId: i.variantId, slug: i.product.status === 'PUBLISHED' ? i.product.slug : null, name: i.name, colorName: i.colorName, sizeLabel: i.sizeLabel, qty: i.qty, unitGrossIrr: String(i.unitGrossIrr), unitPriceIrr: String(i.unitPriceIrr), lineTotalIrr: String(i.lineTotalIrr), picture: pictures(i.productId, i.colorId) }
  }
}
