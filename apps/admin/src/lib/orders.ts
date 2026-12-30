import type { Attempt, Order, OrderState } from './types.ts'

/** As the server knows them; a test compares the two lists. */
export const PROVINCES = ['آذربایجان شرقی', 'آذربایجان غربی', 'اردبیل', 'اصفهان', 'البرز', 'ایلام', 'بوشهر', 'تهران', 'چهارمحال و بختیاری', 'خراسان جنوبی', 'خراسان رضوی', 'خراسان شمالی', 'خوزستان', 'زنجان', 'سمنان', 'سیستان و بلوچستان', 'فارس', 'قزوین', 'قم', 'کردستان', 'کرمان', 'کرمانشاه', 'کهگیلویه و بویراحمد', 'گلستان', 'گیلان', 'لرستان', 'مازندران', 'مرکزی', 'هرمزگان', 'همدان', 'یزد']

export const STATES: Record<OrderState, readonly [tone: string, name: string]> = {
  PENDING_PAYMENT: ['mute', 'در انتظار پرداخت'], PAYMENT_REVIEW: ['bad', 'بررسی پرداخت'], PAID: ['wait', 'پرداخت‌شده'], PROCESSING: ['wait', 'در حال بسته‌بندی'],
  SHIPPED: ['info', 'ارسال‌شده'], DELIVERED: ['ok', 'تحویل‌شده'], CANCELLED: ['mute', 'لغوشده'], EXPIRED: ['mute', 'پرداخت‌نشده'],
}
/** The way of an order that goes well. */
export const WAY = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] as const
export type Step = Exclude<(typeof WAY)[number], 'PAID'>
/** What the person who prepares orders does next. The server allows only this one step. */
export const NEXT: Partial<Record<OrderState, readonly [to: Step, button: string, done: string]>> = {
  PAID: ['PROCESSING', 'شروع بسته‌بندی', 'بسته‌بندی شروع شد'], PROCESSING: ['SHIPPED', 'ارسال شد', 'سفارش ارسال شد'], SHIPPED: ['DELIVERED', 'به دست مشتری رسید', 'سفارش تحویل شد'],
}
export const canCancel = (s: OrderState) => s === 'PENDING_PAYMENT' || s === 'PAYMENT_REVIEW' || s === 'PAID' || s === 'PROCESSING'
/** Only a confirmed payment of an order in review can be accepted. Who may not see payments goes by the money that has arrived. */
export const canAccept = (o: Pick<Order, 'status' | 'payments' | 'receivedIrr' | 'refundDueIrr'>) => o.status === 'PAYMENT_REVIEW' && (o.payments ? o.payments.some((p) => p.status === 'SUCCEEDED') : o.receivedIrr !== '0' && o.refundDueIrr === '0')
/** Is there something that the gateway could still say? */
export const canAsk = (o: Pick<Order, 'payments'>) => (o.payments ?? []).some((p) => p.status === 'REDIRECTED' || p.endedByUs)

/** A test is always called a test. */
export const gatewayName = (provider: string) => provider === 'sandbox' ? 'درگاه آزمایشی' : 'درگاه اینترنتی'
const ATTEMPTS: Record<Attempt['status'], readonly [tone: string, name: string]> = {
  CREATED: ['mute', 'شروع‌شده'], REDIRECTED: ['wait', 'بی‌پاسخ'], SUCCEEDED: ['ok', 'پرداخت‌شده'], SURPLUS: ['bad', 'پول اضافه'], FAILED: ['mute', 'ناموفق'], CANCELLED: ['mute', 'انصراف مشتری'],
}
/** One that ended with its order was not given up by the customer. */
export const attemptOf = (p: Pick<Attempt, 'status' | 'endedByUs'>) => p.status === 'CANCELLED' && p.endedByUs ? ['mute', 'بسته‌شده با سفارش'] as const : ATTEMPTS[p.status]
export const localPhone = (p: string) => p.replace(/^\+98/, '0')
export const place = (a: { province: string; city: string }) => a.province === a.city ? a.city : `${a.province}، ${a.city}`
