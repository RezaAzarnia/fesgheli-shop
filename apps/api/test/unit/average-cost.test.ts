import { describe, expect, it } from 'vitest'
import { averaged, landed, withoutPurchase } from '../../src/business/purchases.service.js'

describe('the buying price (ADR 0018, 2)', () => {
  it('is the average over what lies there and what comes', () => {
    expect(averaged(10, 1000n, 10, 2000n)).toBe(1500n); expect(averaged(1, 1000n, 2, 2000n)).toBe(1670n) // whole tomans
    expect(averaged(0, 1000n, 5, 2000n)).toBe(2000n); expect(averaged(7, null, 5, 2000n)).toBe(2000n); expect(averaged(5, 1000n, 5, 0n)).toBe(500n)
  })
  it('extra costs are spread by value, or by pieces when the goods were free', () => {
    expect(landed([{ qty: 1, unit: 1000n }, { qty: 2, unit: 2000n }], 500n)).toEqual([1100n, 2200n]); expect(landed([{ qty: 3, unit: 0n }, { qty: 2, unit: 0n }], 100n)).toEqual([20n, 20n]); expect(landed([{ qty: 3, unit: 70n }], 0n)).toEqual([70n])
  })
  it('taking a purchase back turns it round, also after some were sold or bought since', () => {
    expect(withoutPurchase(20, averaged(10, 1000n, 10, 2000n), 10, 2000n, 1000n)).toBe(1000n)
    expect(withoutPurchase(15, 1500n, 10, 2000n, 1000n)).toBe(500n) // five were sold at the average
    expect(withoutPurchase(10, 2000n, 10, 2000n, 1000n)).toBe(1000n); expect(withoutPurchase(12, 2000n, 5, 2000n, null)).toBeNull(); expect(withoutPurchase(12, null, 5, 2000n, 900n)).toBeNull()
    expect(withoutPurchase(12, 500n, 10, 2000n, 900n)).toBe(900n) // changed by hand since: no sensible average
  })
})
