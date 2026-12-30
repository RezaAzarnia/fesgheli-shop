import type { Order, OrderItem, Profile } from '../types'

/** «س.ا» avatar initials; without a name the letter of the shop. */
export function initials(p: Profile) {
  return [p.firstName, p.lastName].map((x) => x.trim().charAt(0)).filter(Boolean).join('.') || 'ف'
}
/** Only pages of this shop: an address from outside must not lead away after the sign-in. */
export const inside = (next: string | null) => (next && /^\/(?![/\\])/.test(next) ? next : '/account')
export const fullName = (p: Profile) => `${p.firstName} ${p.lastName}`.trim()

/** «تهران، خیابان ملاصدرا (سارا احمدی)» — the short destination line on order cards. */
export function orderDestination(order: Order) {
  return `${order.shipTo.address.split('،').slice(0, 2).join('،').trim()} (${order.shipTo.recipient})`
}

/** «کرم استخوانی • ۶ تا ۱۲ ماه» */
export function itemVariant(item: OrderItem) {
  return `${item.color} • ${item.size}`
}
