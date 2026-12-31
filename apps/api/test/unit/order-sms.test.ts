import { describe, expect, it } from 'vitest'
import { maxOrderSmsPerDay, renderSmsTemplate } from '../../src/business/order-sms.service.js'

describe('order SMS helpers (ADR 0018, 12)', () => {
  it('caps order SMS at 20% of the daily budget so OTP codes keep the rest', () => {
    expect(maxOrderSmsPerDay(2000)).toBe(400)
    expect(maxOrderSmsPerDay(100)).toBe(20)
    expect(maxOrderSmsPerDay(1)).toBe(1)
  })

  it('renders order SMS templates safely with explicit placeholders', () => {
    expect(renderSmsTemplate('سفارش {number} ارسال شد. کد رهگیری: {tracking}', { number: 'FES-100001', tracking: '12345' })).toBe('سفارش FES-100001 ارسال شد. کد رهگیری: 12345')
    expect(renderSmsTemplate('سفارش {number} ارسال شد. کد رهگیری: {tracking}', { number: 'FES-100002' })).toBe('سفارش FES-100002 ارسال شد. کد رهگیری: -')
  })
})
