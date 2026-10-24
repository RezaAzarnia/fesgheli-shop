import type { CartRow, CartTotals, CheckoutInfo } from '../context/shop'
import type { Order } from '../types'
import { DELIVERY_SLOTS, PAYMENT_METHODS } from './checkout'
import { formatPersianDate, formatTime, upcomingDeliveryDays } from './dates'
import { toEn } from './format'

export const NEW_ORDER_SHIPPING_METHOD = 'ارسال عادی با بسته‌بندی محافظ الیاف'

export function fullAddress(c: Pick<CheckoutInfo, 'province' | 'city' | 'street'>) {
  return c.province === c.city ? `${c.city}، ${c.street}` : `${c.province}، ${c.city}، ${c.street}`
}

export function deliveryLabel(c: Pick<CheckoutInfo, 'dayIndex' | 'slotIndex'>) {
  const day = upcomingDeliveryDays(4)[c.dayIndex] ?? upcomingDeliveryDays(1)[0]
  return `${day.label}، ${DELIVERY_SLOTS[c.slotIndex] ?? DELIVERY_SLOTS[0]}`
}

/**
 * Builds an order record from the current cart and checkout details. Used by the demo
 * payment flow only — no payment gateway is contacted.
 */
export function buildOrder(cart: CartRow[], totals: CartTotals, checkout: CheckoutInfo, now = new Date()): Order {
  const id = `FES-${String(now.getTime()).slice(-8)}`
  const promoShare = totals.promo / Math.max(1, totals.count)
  return {
    id,
    date: formatPersianDate(now),
    time: formatTime(now),
    status: 'processing',
    items: cart.map((r) => ({
      slug: r.slug,
      color: r.color,
      size: r.size,
      qty: r.qty,
      // A promo code is spread evenly over the pieces so item totals still add up.
      unitPrice: Math.round(r.product.price - promoShare),
      unitCompareAt: r.product.compareAt ?? r.product.price,
    })),
    shippingMethod: NEW_ORDER_SHIPPING_METHOD,
    shippingNote: 'سفیر اختصاصی و پست پیشتاز',
    shippingCost: totals.shipping,
    deliverySlot: deliveryLabel(checkout),
    shipTo: {
      recipient: checkout.recipient,
      phone: toEn(checkout.phone),
      address: fullAddress(checkout),
      postalCode: toEn(checkout.postalCode),
    },
    payment: {
      gateway: PAYMENT_METHODS[checkout.paymentMethod],
      trackingCode: `TR-${String(now.getTime()).slice(-10)}`,
      referenceCode: String(now.getTime() * 7).slice(-10),
      maskedCard: '****-****-****-****',
      paidAt: `${formatPersianDate(now)} — ساعت ${formatTime(now, true)}`,
    },
  }
}
