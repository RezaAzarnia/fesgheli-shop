import type { Order, OrderDetails, OrderItem, OrderStatus } from '../types'
import { pictureUrl, toman } from './catalog'
import { formatPersianDate, formatTime } from './dates'
import type { OrderCardDto, OrderDto, OrderState } from './server'

const STATUS: Record<OrderState, OrderStatus> = {
  PENDING_PAYMENT: 'awaiting-payment', PAYMENT_REVIEW: 'review', PAID: 'processing', PROCESSING: 'processing', SHIPPED: 'shipped', DELIVERED: 'delivered', CANCELLED: 'cancelled', EXPIRED: 'expired',
}
export const orderStatusLabel: Record<OrderStatus, string> = {
  'awaiting-payment': 'در انتظار پرداخت', review: 'در حال بررسی پرداخت', processing: 'در حال آماده‌سازی و بسته‌بندی لطیف', shipped: 'ارسال‌شده', delivered: 'تحویل داده شده', cancelled: 'لغوشده', expired: 'پرداخت‌نشده و پایان‌یافته',
}

/** A paid order of the lists. One that was paid and cancelled shows its invoice on its own page. */
export const hasInvoice = (o: Order) => ['processing', 'shipped', 'delivered'].includes(o.status)

/** Shown wherever a payment is named. A test is always called a test. */
export const gatewayName = (provider: string) => (provider === 'sandbox' ? 'درگاه آزمایشی' : 'درگاه پرداخت اینترنتی')

/** +989123456789 → 09123456789 */
export const localPhone = (phone: string) => phone.replace(/^\+98/, '0')

export function fullAddress(a: { province: string; city: string; street: string }) {
  return a.province === a.city ? `${a.city}، ${a.street}` : `${a.province}، ${a.city}، ${a.street}`
}

const moment = (iso: string) => { const d = new Date(iso); return `${formatPersianDate(d).split(' ').slice(0, 2).join(' ')} — ${formatTime(d)}` }

export function orderOf(d: OrderCardDto): Order {
  const at = new Date(d.placedAt)
  return {
    id: d.number, date: formatPersianDate(at), time: formatTime(at), status: STATUS[d.status], count: d.count, total: toman(d.totalIrr), trackingCode: d.trackingCode,
    items: d.items.map((i): OrderItem => ({ key: i.variantId, slug: i.slug, name: i.name, image: pictureUrl(i.picture ?? undefined, 320), color: i.colorName, size: i.sizeLabel, qty: i.qty, unitPrice: toman(i.unitPriceIrr), unitGross: toman(i.unitGrossIrr) })),
    shipTo: { recipient: d.shipTo.recipient, phone: localPhone(d.shipTo.phone), address: fullAddress(d.shipTo), postalCode: d.shipTo.postalCode },
  }
}

export function detailsOf(d: OrderDto): OrderDetails {
  const paid = d.payment?.paidAt ? new Date(d.payment.paidAt) : null
  return {
    ...orderOf(d), subtotal: toman(d.itemsGrossIrr), discount: toman(d.discountIrr), shipping: toman(d.shippingIrr), shippingMethod: d.shippingName, refundDue: toman(d.refundDueIrr),
    canPay: d.canPay, awaiting: d.awaiting, payOpen: d.payOpen, canCancel: d.canCancel, payUntil: formatTime(new Date(d.payUntil)),
    // Money that waits for a decision of the shop settles nothing yet: no invoice before the order counts as paid.
    payment: d.payment && d.steps.some((s) => s.status === 'PAID') ? { gateway: gatewayName(d.payment.provider), test: d.payment.provider === 'sandbox', reference: d.payment.reference ?? '—', maskedCard: d.payment.maskedPan ?? '—', paidAt: paid ? `${formatPersianDate(paid)} — ساعت ${formatTime(paid, true)}` : '—' } : null,
    reached: Object.fromEntries(d.steps.map((s) => [s.status, moment(s.at)])),
  }
}
