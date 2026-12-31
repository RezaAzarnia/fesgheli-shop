import { describe, expect, it } from 'vitest'
import { computeCouponDiscount, MIN_PAYABLE_GOODS_IRR, returnLineRefund, splitDiscount } from '../../src/orders/discount.js'

describe('coupons and whole-order discounts (ADR 0018, 5-6)', () => {
  it('calculates percent coupons with max cap and payable floor', () => {
    expect(computeCouponDiscount({ kind: 'PERCENT', percent: 20, amountIrr: null, minGoodsIrr: 0n, maxDiscountIrr: null }, 500_000n)).toBe(100_000n)
    expect(computeCouponDiscount({ kind: 'PERCENT', percent: 20, amountIrr: null, minGoodsIrr: 0n, maxDiscountIrr: 50_000n }, 500_000n)).toBe(50_000n)
    expect(computeCouponDiscount({ kind: 'PERCENT', percent: 15, amountIrr: null, minGoodsIrr: 0n, maxDiscountIrr: null }, 100_000n)).toBe(15_000n)
    // Below minimum goods
    expect(computeCouponDiscount({ kind: 'PERCENT', percent: 10, amountIrr: null, minGoodsIrr: 200_000n, maxDiscountIrr: null }, 199_990n)).toBe(0n)
    // Never leaves less than 1,000 tomans (10,000 rials) payable
    expect(computeCouponDiscount({ kind: 'PERCENT', percent: 90, amountIrr: null, minGoodsIrr: 0n, maxDiscountIrr: null }, 50_000n)).toBe(40_000n)
    expect(computeCouponDiscount({ kind: 'FIXED', percent: null, amountIrr: 100_000n, minGoodsIrr: 0n, maxDiscountIrr: null }, 50_000n)).toBe(50_000n - MIN_PAYABLE_GOODS_IRR)
    expect(computeCouponDiscount({ kind: 'FIXED', percent: null, amountIrr: 100_000n, minGoodsIrr: 0n, maxDiscountIrr: null }, MIN_PAYABLE_GOODS_IRR)).toBe(0n)
  })

  it('calculates fixed coupons in whole tomans', () => {
    expect(computeCouponDiscount({ kind: 'FIXED', percent: null, amountIrr: 35_000n, minGoodsIrr: 100_000n, maxDiscountIrr: null }, 150_000n)).toBe(35_000n)
    expect(computeCouponDiscount({ kind: 'FIXED', percent: null, amountIrr: 35_000n, minGoodsIrr: 200_000n, maxDiscountIrr: null }, 150_000n)).toBe(0n)
  })

  it('splits whole-order discount across lines exactly in whole tomans', () => {
    const shares = splitDiscount([100_000n, 100_000n, 100_000n], 100_000n)
    expect(shares.reduce((a, b) => a + b, 0n)).toBe(100_000n)
    expect(shares.every((s) => s % 10n === 0n)).toBe(true)
    expect(shares).toEqual([33_330n, 33_330n, 33_340n])

    expect(splitDiscount([50_000n, 150_000n], 0n)).toEqual([0n, 0n])
    expect(splitDiscount([50_000n, 150_000n], 200_000n)).toEqual([50_000n, 150_000n])
  })

  it('computes exact partial and full return refunds matching frozen discount share', () => {
    // 3 pieces at 100,000 rials each = 300,000 rials, discount share = 100,000 -> net = 200,000
    const r1 = returnLineRefund(300_000n, 100_000n, 3, 0, 1)
    const r2 = returnLineRefund(300_000n, 100_000n, 3, 1, 1)
    const r3 = returnLineRefund(300_000n, 100_000n, 3, 2, 1)
    expect(r1 + r2 + r3).toBe(200_000n)
    expect([r1, r2, r3].every((r) => r % 10n === 0n)).toBe(true)
    expect(returnLineRefund(300_000n, 100_000n, 3, 0, 3)).toBe(200_000n)
    expect(() => returnLineRefund(300_000n, 0n, 2, 1, 2)).toThrow()
  })
})
