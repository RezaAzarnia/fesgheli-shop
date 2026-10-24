import type { Order, OrderItem } from '../types'

/** «س.ا» avatar initials. */
export function initials(first: string, last: string) {
  return `${first.trim().charAt(0)}.${last.trim().charAt(0)}`
}

/** «تهران، خیابان ملاصدرا (سارا احمدی)» — the short destination line on order cards. */
export function orderDestination(order: Order) {
  return `${order.shipTo.address.split('،').slice(0, 2).join('،').trim()} (${order.shipTo.recipient})`
}

/** Variant line of an order item: «کرم استخوانی • ۶ تا ۱۲ ماه», or only the size for one-size goods. */
export function itemVariant(item: OrderItem) {
  return item.size.startsWith('ابعاد') ? item.size : `${item.color} • ${item.size}`
}
