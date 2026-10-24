import type { CheckoutInfo } from '../context/shop'
import { toEn } from './format'

/** ui/v3_2 delivery time slots. */
export const DELIVERY_SLOTS = ['۹ تا ۱۲ (صبح)', '۱۲ تا ۱۵ (ظهر)', '۱۵ تا ۱۸ (عصر)', '۱۸ تا ۲۱ (شب)']

/** ui/svg payment options. */
export const PAYMENT_METHODS: Record<CheckoutInfo['paymentMethod'], string> = {
  pasargad: 'درگاه بانک پاسارگاد',
  melli: 'درگاه بانک ملی ایران',
  mellat: 'درگاه به‌پرداخت ملت',
  shetab: 'پرداخت مستقیم شتاب',
}

/** Field-level validity of the shipping step (true = invalid). */
export function validateCheckout(c: CheckoutInfo) {
  return {
    recipient: c.recipient.trim().length < 3,
    phone: !/^09\d{9}$/.test(toEn(c.phone).replace(/\s/g, '')),
    street: c.street.trim().length < 8,
    postalCode: !/^\d{10}$/.test(toEn(c.postalCode).replace(/\s|-/g, '')),
  }
}

export function isCheckoutComplete(c: CheckoutInfo) {
  return !Object.values(validateCheckout(c)).some(Boolean)
}
