import { Inject, Injectable, Logger } from '@nestjs/common'
import { createHash } from 'node:crypto'
import { AppError } from '../common/problem.js'
import type { Order, PaymentAttempt, Prisma } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import { lockStock, moveStock } from '../inventory/ledger.js'
import { type Answer, ask, type Gateway, GATEWAY } from './gateway.js'
import type { OrderState } from './orders.dto.js'

type Tx = Prisma.TransactionClient
export interface Actor { kind: 'CUSTOMER' | 'STAFF' | 'SYSTEM'; staffId?: string; note?: string }
export const MAX_ATTEMPTS = 5
/** So long after the end of the time without any answer a person is asked to look. */
export const REVIEW_AFTER_MS = 60 * 60_000
/** So long a gateway without an answer is asked again. */
const ASK_FOR_MS = 24 * 60 * 60_000
export const invalidState = () => new AppError(409, 'INVALID_STATE', 'This is not possible in the present state of the order')

/** The first lock of everything that changes an order; whoever comes second sees what the first one did. */
export async function lockOrder(tx: Tx, id: string): Promise<Order> {
  await tx.$queryRaw`SELECT 1 FROM orders WHERE id = ${id}::uuid FOR UPDATE`
  return tx.order.findUniqueOrThrow({ where: { id } })
}
/** The one place where an order gets another status: the version goes up and the step is written down. The database refuses steps that do not exist. */
export async function step(tx: Tx, o: Pick<Order, 'id' | 'status'>, to: OrderState, by: Actor, more: Prisma.OrderUncheckedUpdateInput = {}): Promise<void> {
  await tx.order.update({ where: { id: o.id }, data: { ...more, status: to, version: { increment: 1 } }, select: { id: true } })
  await tx.$executeRaw`INSERT INTO order_status_history (order_id, from_status, to_status, actor, staff_id, note) VALUES (${o.id}::uuid, ${o.status}, ${to}, ${by.kind}, ${by.staffId ?? null}::uuid, ${by.note ?? null})`
}
/** Another id than the order's own, always the same for this order: the ledger then takes the goods back once and never again. */
const returnOf = (orderId: string) => { const h = createHash('sha256').update(`return\n${orderId}`).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}` }

@Injectable()
export class PaymentsService {
  private readonly log = new Logger('Payments')
  constructor(private readonly db: PrismaService, @Inject(GATEWAY) readonly gateway: Gateway | null) {}

  /**
   * Where the customer pays. An open attempt is asked first and then used again, so nobody is sent to two payment pages for one order.
   * null: the gateway cannot be reached now; the order stands and this can be asked again.
   */
  async payUrl(orderId: string): Promise<string | null> {
    const g = this.gateway; if (!g) throw new AppError(409, 'CHECKOUT_CLOSED', 'Nothing can be ordered at the moment')
    await this.check(orderId)
    const now = async () => { const o = await this.db.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: { orderBy: { createdAt: 'desc' } } } }); return { o, open: o.payments.find((p) => p.status === 'CREATED' || p.status === 'REDIRECTED') } }
    let { o, open } = await now()
    if (o.status !== 'PENDING_PAYMENT' || o.expiresAt <= new Date()) throw invalidState()
    if (open?.status === 'REDIRECTED') return open.payUrl
    if (!open) {
      await this.db.change(async (tx) => {
        const fresh = await lockOrder(tx, orderId), all = await tx.paymentAttempt.findMany({ where: { orderId }, select: { status: true } })
        if (fresh.status !== 'PENDING_PAYMENT') throw invalidState()
        if (all.some((p) => p.status === 'CREATED' || p.status === 'REDIRECTED')) return
        if (all.length >= MAX_ATTEMPTS) throw new AppError(409, 'TOO_MANY_ATTEMPTS', 'There were too many attempts to pay this order')
        await newAttempt(tx, fresh, g.name)
      });
      ({ o, open } = await now())
      if (!open) throw invalidState()
      if (open.status === 'REDIRECTED') return open.payUrl
    }
    let started: { token: string; url: string }
    try { started = await g.start({ amountIrr: o.totalIrr, orderNumber: o.number, expiresAt: o.expiresAt }) } catch (err) { this.log.error({ err, order: o.number }, 'the payment gateway could not be reached'); return null }
    // Of several requests at once only one token is kept and shown; the others were never seen by anybody.
    await this.db.paymentAttempt.updateMany({ where: { id: open.id, status: 'CREATED' }, data: { status: 'REDIRECTED', token: started.token, payUrl: started.url } })
    const kept = await this.db.paymentAttempt.findUniqueOrThrow({ where: { id: open.id } })
    if (kept.status !== 'REDIRECTED') throw invalidState() // cancelled meanwhile
    return kept.payUrl
  }

  /** Asks the gateway about everything of this order that it has not answered for good, and writes down what it says. Safe to repeat. */
  async check(orderId: string): Promise<{ unknown: boolean; endedUnknown: boolean }> {
    const open = await this.db.paymentAttempt.findMany({ where: { orderId, token: { not: null }, OR: [{ status: 'REDIRECTED' }, { status: 'CANCELLED', endedByUs: true }] }, orderBy: { createdAt: 'asc' } })
    let unknown = false, endedUnknown = false
    for (const a of open) {
      const g = this.gateway?.name === a.provider ? this.gateway : null
      const answer: Answer = g ? await ask(g, a.token!, this.log) : { state: 'UNKNOWN' }
      if (answer.state === 'UNKNOWN') { if (a.status === 'REDIRECTED') unknown = true; else endedUnknown = true }
      await this.record(a, answer)
    }
    return { unknown, endedUnknown }
  }

  private record(asked: PaymentAttempt, answer: Answer): Promise<void> {
    return this.db.change(async (tx) => {
      const o = await lockOrder(tx, asked.orderId), a = await tx.paymentAttempt.findUniqueOrThrow({ where: { id: asked.id } }), at = new Date()
      const note = (data: Prisma.PaymentAttemptUpdateInput) => tx.paymentAttempt.update({ where: { id: a.id }, data: { lastAnswer: answer.state, askedAt: at, ...data }, select: { id: true } })
      if (a.status === 'SUCCEEDED' || a.status === 'SURPLUS') return // twenty returns at once: the first one did it
      if (answer.state === 'PENDING' || answer.state === 'UNKNOWN') return void (await note({}))
      if (answer.state === 'NOT_PAID') return void (await note(a.status === 'REDIRECTED' ? { status: answer.how, endedAt: at } : {}))
      // Money is there. It pays the order only if it is the whole amount and the order was not paid by another attempt.
      const whole = answer.receivedIrr === a.amountIrr, first = !(await tx.paymentAttempt.count({ where: { orderId: o.id, status: 'SUCCEEDED' } })), counts = whole && first
      await note({ status: counts ? 'SUCCEEDED' : 'SURPLUS', receivedIrr: answer.receivedIrr, reference: answer.reference, maskedPan: answer.maskedPan, endedAt: at })
      await tx.order.update({ where: { id: o.id }, data: { receivedIrr: { increment: answer.receivedIrr }, ...(counts ? {} : { refundDueIrr: { increment: answer.receivedIrr } }) }, select: { id: true } })
      if (!counts) {
        this.log.error({ order: o.number, whole, first }, 'money arrived that does not pay the order: it must be given back')
        if (o.status === 'PENDING_PAYMENT' || o.status === 'EXPIRED' || (o.status === 'CANCELLED' && !o.paidAt)) await step(tx, o, 'PAYMENT_REVIEW', { kind: 'SYSTEM', note: 'مبلغ دریافت‌شده با مبلغ سفارش برابر نیست' })
        return
      }
      const held = await tx.stockReservation.count({ where: { orderId: o.id, status: 'HELD' } })
      if (o.status === 'PENDING_PAYMENT' || (o.status === 'PAYMENT_REVIEW' && held)) {
        if (await this.sell(tx, o, { kind: 'SYSTEM' })) return
        // Held goods are always there, so this is a fault of ours. The money stays written down and a person sees the order.
        this.log.error({ order: o.number }, 'paid goods could not leave the stock')
        if (o.status === 'PENDING_PAYMENT') await step(tx, o, 'PAYMENT_REVIEW', { kind: 'SYSTEM', note: 'پرداخت شد ولی کالا از موجودی کم نشد' })
        return
      }
      if (o.status === 'EXPIRED' || o.status === 'CANCELLED') await step(tx, o, 'PAYMENT_REVIEW', { kind: 'SYSTEM', note: 'پرداخت پس از پایان سفارش رسید' })
      this.log.warn({ order: o.number }, 'a payment arrived late: a person must decide')
    })
  }

  /** The paid goods leave the stock. The reservation ends first: the other way round the last piece could not be sold. Answers false if goods are missing. */
  async sell(tx: Tx, o: Order, by: Actor): Promise<boolean> {
    const items = await tx.orderItem.findMany({ where: { orderId: o.id }, select: { variantId: true, qty: true } })
    await lockStock(tx, items.map((i) => i.variantId))
    await tx.stockReservation.updateMany({ where: { orderId: o.id, status: 'HELD' }, data: { status: 'CONSUMED' } })
    const refused = await moveStock(tx, { id: o.id, reason: 'SALE', note: o.number, staffId: null }, items.map((i) => ({ variantId: i.variantId, delta: -i.qty })))
    if (refused.length) return false
    await step(tx, o, 'PAID', by, { paidAt: new Date() })
    return true
  }

  /** Lets the held goods go and ends what is still open. The gateway was asked before; it may still say later that somebody paid. */
  async release(tx: Tx, o: Order, to: 'EXPIRED' | 'CANCELLED', by: Actor, more: Prisma.OrderUncheckedUpdateInput = {}): Promise<void> {
    const held = await tx.stockReservation.findMany({ where: { orderId: o.id, status: 'HELD' }, select: { variantId: true } })
    if (held.length) { await lockStock(tx, held.map((h) => h.variantId)); await tx.stockReservation.updateMany({ where: { orderId: o.id, status: 'HELD' }, data: { status: 'RELEASED' } }) }
    await tx.paymentAttempt.updateMany({ where: { orderId: o.id, status: { in: ['CREATED', 'REDIRECTED'] } }, data: { status: 'CANCELLED', endedByUs: true, endedAt: new Date() } })
    await step(tx, o, to, by, more)
  }

  /** Sold goods come back; what was received is owed. */
  async takeBack(tx: Tx, o: Order, by: Actor): Promise<void> {
    const items = await tx.orderItem.findMany({ where: { orderId: o.id }, select: { variantId: true, qty: true } })
    const refused = await moveStock(tx, { id: returnOf(o.id), reason: 'RETURN', note: o.number, staffId: by.staffId ?? null }, items.map((i) => ({ variantId: i.variantId, delta: i.qty })))
    if (refused.length) throw new Error(`the goods of ${o.number} could not be put back: ${refused[0]!.code}`)
    await step(tx, o, 'CANCELLED', by, { refundDueIrr: o.receivedIrr })
  }

  /**
   * One look at an unpaid order, by the job. Answers when to look again, or null when there is nothing left to do.
   * Goods are released only after the gateway has answered; without an answer they stay held and a person sees the order after an hour.
   */
  async settle(orderId: string, now = Date.now()): Promise<Date | null> {
    const { unknown } = await this.check(orderId), o = await this.db.order.findUniqueOrThrow({ where: { id: orderId } }), end = o.expiresAt.getTime()
    if (o.status === 'EXPIRED' || o.status === 'CANCELLED') return this.settleEnded(o, now)
    if (o.status !== 'PENDING_PAYMENT' && o.status !== 'PAYMENT_REVIEW') return null
    if (o.status === 'PENDING_PAYMENT' && end > now) return new Date(end + 30_000) // a little later, so that a payment of the last second is seen
    if (o.status === 'PENDING_PAYMENT' && !unknown) {
      const done = await this.db.change(async (tx) => {
        const fresh = await lockOrder(tx, orderId)
        // An attempt that began while we were asking has not been asked about.
        if (fresh.status !== 'PENDING_PAYMENT' || (await tx.paymentAttempt.count({ where: { orderId, status: 'REDIRECTED', askedAt: null } }))) return false
        await this.release(tx, fresh, 'EXPIRED', { kind: 'SYSTEM' }); return true
      })
      return done ? new Date(now + REVIEW_AFTER_MS) : new Date(now + 60_000)
    }
    if (o.status === 'PENDING_PAYMENT' && now - end >= REVIEW_AFTER_MS) await this.db.change(async (tx) => { const fresh = await lockOrder(tx, orderId); if (fresh.status === 'PENDING_PAYMENT') await step(tx, fresh, 'PAYMENT_REVIEW', { kind: 'SYSTEM', note: 'درگاه درباره‌ی پرداخت جواب نمی‌دهد' }) })
    return unknown && now - end < ASK_FOR_MS ? new Date(now + 5 * 60_000) : null
  }

  /**
   * Somebody may have been on the payment page when the order ended. One more question an hour later finds money of a customer who never came back.
   * A gateway that gives no answer then is asked every hour for a day; after that a person gets the order, once.
   */
  private async settleEnded(o: Order, now: number): Promise<Date | null> {
    const closed = await this.db.paymentAttempt.findMany({ where: { orderId: o.id, endedByUs: true, status: 'CANCELLED', token: { not: null } }, select: { endedAt: true, lastAnswer: true } })
    if (!closed.length) return null
    // A cancelling out of a review ends no attempt, but it is a new end: from there it is asked for a day again.
    const last = await this.db.orderStatusHistory.findFirst({ where: { orderId: o.id, toStatus: o.status }, orderBy: { id: 'desc' }, select: { createdAt: true } })
    const since = Math.max(last?.createdAt.getTime() ?? 0, ...closed.map((p) => p.endedAt?.getTime() ?? 0))
    if (now < since + REVIEW_AFTER_MS) return new Date(since + REVIEW_AFTER_MS)
    if (!closed.some((p) => p.lastAnswer === 'UNKNOWN')) return null
    if (now - since < ASK_FOR_MS) return new Date(now + REVIEW_AFTER_MS)
    this.log.error({ order: o.number }, 'the gateway has not said for a day whether money arrived after the end of this order')
    await this.db.change(async (tx) => {
      const fresh = await lockOrder(tx, o.id)
      if ((fresh.status !== 'EXPIRED' && fresh.status !== 'CANCELLED') || fresh.paidAt || (await tx.orderStatusHistory.count({ where: { orderId: o.id, toStatus: 'PAYMENT_REVIEW' } }))) return
      await step(tx, fresh, 'PAYMENT_REVIEW', { kind: 'SYSTEM', note: 'درگاه یک روز نگفته است که پس از پایان سفارش پولی رسیده یا نه' })
    })
    return null
  }
}

export const newAttempt = (tx: Tx, o: { id: string; totalIrr: bigint }, provider: string) => tx.$executeRaw`INSERT INTO payment_attempts (order_id, provider, amount_irr) VALUES (${o.id}::uuid, ${provider}, ${o.totalIrr})`
