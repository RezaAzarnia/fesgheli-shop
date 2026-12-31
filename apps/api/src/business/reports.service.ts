import { Injectable } from '@nestjs/common'
import type { StaffActor } from '../access/access.js'
import { writeWorkbook } from '../excel/workbook.js'
import { PrismaService } from '../infra/prisma.service.js'
import { seesCosts } from '../products/variant-view.js'
import { today } from './days.js'
import type { BestSellerDto, ChannelSummaryDto, DailySalesDto, ReportQueryDto, SalesReportDto } from './reports.dto.js'

const SOLD_STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED']
const emptyChannel = (): { orders: number; pieces: number; goods: bigint; shipping: bigint; discounts: bigint; refunds: bigint } => ({
  orders: 0,
  pieces: 0,
  goods: 0n,
  shipping: 0n,
  discounts: 0n,
  refunds: 0n,
})

const toChannelDto = (c: ReturnType<typeof emptyChannel>): ChannelSummaryDto => ({
  orders: c.orders,
  pieces: c.pieces,
  goodsIrr: String(c.goods),
  shippingIrr: String(c.shipping),
  discountsIrr: String(c.discounts),
  refundsIrr: String(c.refunds),
  netSalesIrr: String(c.goods - c.discounts - c.refunds),
})

/**
 * Financial and sales reports (ADR 0018, 11).
 * Uses Tehran calendar days for `paid_at`, `expenses.spent_on`, and `refunds.created_at`.
 * COGS uses frozen `order_items.unit_cost_irr` so changing buying prices today never alters historical profit.
 * Lines with NULL `unit_cost_irr` are counted explicitly as `unknownCostLines`, never treated as zero.
 */
@Injectable()
export class ReportsService {
  constructor(private readonly db: PrismaService) {}

  async sales(me: StaffActor, q: ReportQueryDto): Promise<SalesReportDto> {
    const end = q.to ?? today()
    const start = q.from ?? `${end.slice(0, 7)}-01`
    const showProfit = seesCosts(me)

    const fromTs = new Date(`${start}T00:00:00+03:30`)
    const toTs = new Date(`${end}T23:59:59.999+03:30`)

    const [orders, expensesAgg, refundsAgg] = await Promise.all([
      this.db.order.findMany({
        where: { status: { in: SOLD_STATUSES }, paidAt: { gte: fromTs, lte: toTs } },
        select: {
          id: true,
          channel: true,
          paidAt: true,
          itemsGrossIrr: true,
          productDiscountIrr: true,
          orderDiscountIrr: true,
          shippingIrr: true,
          items: {
            select: {
              variantId: true,
              name: true,
              colorName: true,
              sizeLabel: true,
              sku: true,
              qty: true,
              returnedQty: true,
              lineTotalIrr: true,
              orderDiscountShareIrr: true,
              unitCostIrr: true,
            },
          },
        },
      }),
      this.db.expense.aggregate({
        where: { voidedAt: null, spentOn: { gte: new Date(`${start}T00:00:00.000Z`), lte: new Date(`${end}T00:00:00.000Z`) } },
        _sum: { amountIrr: true },
      }),
      this.db.refund.findMany({
        where: { createdAt: { gte: fromTs, lte: toTs } },
        select: { amountIrr: true, order: { select: { channel: true } } },
      }),
    ])

    const online = emptyChannel()
    const inStore = emptyChannel()
    const days = new Map<string, { orders: number; net: bigint }>()
    const best = new Map<string, { variantId: string; productName: string; colorName: string; sizeLabel: string; sku: string; pieces: number; revenue: bigint }>()
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' })

    let goodsGross = 0n
    let discounts = 0n
    let shipping = 0n
    let cogs = 0n
    let unknownCostLines = 0
    let pieces = 0

    for (const o of orders) {
      const target = o.channel === 'IN_STORE' ? inStore : online
      const oDiscounts = o.productDiscountIrr + o.orderDiscountIrr
      const oNet = o.itemsGrossIrr - oDiscounts
      target.orders += 1
      target.goods += o.itemsGrossIrr
      target.discounts += oDiscounts
      target.shipping += o.shippingIrr
      goodsGross += o.itemsGrossIrr
      discounts += oDiscounts
      shipping += o.shippingIrr

      const dayKey = fmt.format(o.paidAt!)
      const d = days.get(dayKey) ?? { orders: 0, net: 0n }
      d.orders += 1
      d.net += oNet
      days.set(dayKey, d)

      for (const i of o.items) {
        const netQty = i.qty - i.returnedQty
        target.pieces += i.qty
        pieces += i.qty
        if (i.unitCostIrr === null) {
          unknownCostLines += 1
        } else {
          cogs += i.unitCostIrr * BigInt(netQty)
        }
        const prev = best.get(i.variantId) ?? {
          variantId: i.variantId,
          productName: i.name,
          colorName: i.colorName,
          sizeLabel: i.sizeLabel,
          sku: i.sku,
          pieces: 0,
          revenue: 0n,
        }
        prev.pieces += i.qty
        prev.revenue += i.lineTotalIrr - i.orderDiscountShareIrr
        best.set(i.variantId, prev)
      }
    }

    let refundsTotal = 0n
    for (const r of refundsAgg) {
      refundsTotal += r.amountIrr
      if (r.order.channel === 'IN_STORE') inStore.refunds += r.amountIrr
      else online.refunds += r.amountIrr
    }

    const expenses = expensesAgg._sum.amountIrr ?? 0n
    const netSales = goodsGross - discounts - refundsTotal
    const grossProfit = netSales - cogs
    const netProfit = grossProfit - expenses

    const byDay: DailySalesDto[] = [...days.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, v]) => ({ day, orders: v.orders, netSalesIrr: String(v.net) }))

    const bestSellers: BestSellerDto[] = [...best.values()]
      .sort((a, b) => b.pieces - a.pieces || (b.revenue > a.revenue ? 1 : -1))
      .slice(0, 20)
      .map((x) => ({
        variantId: x.variantId,
        productName: x.productName,
        colorName: x.colorName,
        sizeLabel: x.sizeLabel,
        sku: x.sku,
        pieces: x.pieces,
        revenueIrr: String(x.revenue),
      }))

    return {
      from: start,
      to: end,
      orders: orders.length,
      pieces,
      goodsGrossIrr: String(goodsGross),
      discountsIrr: String(discounts),
      shippingIrr: String(shipping),
      refundsIrr: String(refundsTotal),
      netSalesIrr: String(netSales),
      expensesIrr: String(expenses),
      ...(showProfit
        ? {
            cogsIrr: String(cogs),
            unknownCostLines,
            grossProfitIrr: String(grossProfit),
            netProfitIrr: String(netProfit),
          }
        : {}),
      online: toChannelDto(online),
      inStore: toChannelDto(inStore),
      byDay,
      bestSellers,
    }
  }

  async exportExcel(me: StaffActor, q: ReportQueryDto): Promise<{ file: Buffer; filename: string }> {
    const r = await this.sales(me, q)
    const rows: (string | number | null)[][] = [
      ['بازه', `${r.from} تا ${r.to}`, ''],
      ['تعداد سفارش', r.orders, ''],
      ['تعداد کالا', r.pieces, ''],
      ['فروش ناخالص کالا (ریال)', r.goodsGrossIrr, ''],
      ['تخفیف‌ها (ریال)', r.discountsIrr, ''],
      ['هزینه ارسال (ریال)', r.shippingIrr, ''],
      ['مرجوعی و بازپرداخت (ریال)', r.refundsIrr, ''],
      ['فروش خالص (ریال)', r.netSalesIrr, ''],
      ['هزینه‌ها (ریال)', r.expensesIrr, ''],
      ...(r.cogsIrr !== undefined
        ? [
            ['بهای تمام‌شده (ریال)', r.cogsIrr, r.unknownCostLines ? `${r.unknownCostLines} ردیف بدون قیمت خرید` : ''],
            ['سود ناخالص (ریال)', r.grossProfitIrr ?? '', ''],
            ['سود خالص پس از هزینه‌ها (ریال)', r.netProfitIrr ?? '', ''],
          ]
        : []),
      ['', '', ''],
      ['فروش اینترنتی (تعداد سفارش)', r.online.orders, r.online.netSalesIrr],
      ['فروش حضوری (تعداد سفارش)', r.inStore.orders, r.inStore.netSalesIrr],
      ['', '', ''],
      ['پرفروش‌ترین‌ها', 'تعداد', 'فروش (ریال)'],
      ...r.bestSellers.map((b) => [`${b.productName} - ${b.colorName} - ${b.sizeLabel}`, b.pieces, b.revenueIrr]),
    ]
    const file = await writeWorkbook(
      'گزارش فروش',
      [
        { name: 'عنوان', width: 38 },
        { name: 'مقدار', width: 22 },
        { name: 'توضیح', width: 30 },
      ],
      rows,
    )
    return { file, filename: `fesgheli-report-${r.from}-${r.to}.xlsx` }
  }
}
