/** Pure money math for coupons, whole-order discounts, and returns (ADR 0018, 5-6, 8). */

/** Minimum goods payable after a coupon (1,000 tomans = 10,000 rials) so a real gateway never refuses a zero order. */
export const MIN_PAYABLE_GOODS_IRR = 10_000n

/** Round to whole tomans (nearest 10 rials). */
export const roundTomans = (n: bigint): bigint => ((n + 5n) / 10n) * 10n

/** Floor to whole tomans (multiple of 10 rials). */
export const floorTomans = (n: bigint): bigint => (n / 10n) * 10n

export interface CouponRule {
  kind: 'PERCENT' | 'FIXED' | string
  percent: number | null
  amountIrr: bigint | null
  minGoodsIrr: bigint
  maxDiscountIrr: bigint | null
}

/**
 * Compute discount in rials (whole tomans) for a coupon against the goods subtotal after product discounts.
 * Never drops payable goods below MIN_PAYABLE_GOODS_IRR.
 */
export function computeCouponDiscount(rule: CouponRule, goodsIrr: bigint): bigint {
  if (goodsIrr <= MIN_PAYABLE_GOODS_IRR || goodsIrr < rule.minGoodsIrr) return 0n
  let raw: bigint
  if (rule.kind === 'PERCENT') {
    if (!rule.percent || rule.percent <= 0) return 0n
    raw = floorTomans((goodsIrr * BigInt(rule.percent)) / 100n)
    if (rule.maxDiscountIrr !== null && raw > rule.maxDiscountIrr) raw = rule.maxDiscountIrr
  } else {
    if (!rule.amountIrr || rule.amountIrr <= 0n) return 0n
    raw = floorTomans(rule.amountIrr)
  }
  const cap = floorTomans(goodsIrr - MIN_PAYABLE_GOODS_IRR)
  if (raw > cap) raw = cap
  return raw > 0n ? raw : 0n
}

/**
 * Spread a whole-order discount over order lines in whole tomans so the sum matches exactly.
 * Any rounding remainder goes on the last line with positive remaining amount.
 */
export function splitDiscount(lineTotals: readonly bigint[], discountIrr: bigint): bigint[] {
  const out = lineTotals.map(() => 0n)
  if (discountIrr <= 0n || lineTotals.length === 0) return out
  const sum = lineTotals.reduce((a, b) => a + b, 0n)
  if (sum <= 0n) return out
  let left = discountIrr > sum ? sum : discountIrr
  let lastIdx = -1
  for (let i = 0; i < lineTotals.length; i++) {
    const t = lineTotals[i]!
    if (t > 0n) lastIdx = i
    if (i === lineTotals.length - 1) continue
    const share = floorTomans((discountIrr * t) / sum)
    const clamped = share > t ? t : share > left ? left : share
    out[i] = clamped
    left -= clamped
  }
  if (lastIdx >= 0 && left > 0n) {
    // Walk backwards if the last line cannot absorb all remainder.
    for (let i = lastIdx; i >= 0 && left > 0n; i--) {
      const room = lineTotals[i]! - out[i]!
      if (room <= 0n) continue
      const add = left > room ? room : left
      out[i] = out[i]! + add
      left -= add
    }
  }
  return out
}

/**
 * Net refund for returning `returnQty` pieces of an order line whose gross line total (after product discount)
 * is `lineTotalIrr` and frozen whole-order discount share is `discountShareIrr`.
 * Returning the final remaining pieces always yields the exact remaining net amount so no toman is lost or gained.
 */
export function returnLineRefund(
  lineTotalIrr: bigint,
  discountShareIrr: bigint,
  qty: number,
  alreadyReturnedQty: number,
  returnQty: number,
): bigint {
  if (qty <= 0 || returnQty <= 0 || alreadyReturnedQty + returnQty > qty) {
    throw new Error('Invalid return quantity')
  }
  const netTotal = lineTotalIrr - discountShareIrr
  if (netTotal <= 0n) return 0n
  const priorRefund = floorTomans((netTotal * BigInt(alreadyReturnedQty)) / BigInt(qty))
  const nextRefund =
    alreadyReturnedQty + returnQty === qty
      ? floorTomans(netTotal)
      : floorTomans((netTotal * BigInt(alreadyReturnedQty + returnQty)) / BigInt(qty))
  const diff = nextRefund - priorRefund
  return diff > 0n ? diff : 0n
}
