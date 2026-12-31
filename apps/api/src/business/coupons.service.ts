import { Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { invalid, notFound, orDuplicate, stale } from '../catalog/base-lists.js'
import type { Coupon } from '../generated/prisma/client.js'
import { PrismaService } from '../infra/prisma.service.js'
import type { CouponDto, CouponInputDto, CouponKind, CouponUpdateDto } from './coupons.dto.js'

const USED_STATUSES = ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'PAYMENT_REVIEW']

@Injectable()
export class CouponsService {
  constructor(private readonly db: PrismaService, private readonly audit: AuditService) {}

  async list(): Promise<CouponDto[]> {
    const [rows, counts] = await Promise.all([
      this.db.coupon.findMany({ orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }] }),
      this.db.order.groupBy({ by: ['couponId'], where: { couponId: { not: null }, status: { in: USED_STATUSES } }, _count: true }),
    ])
    const byId = new Map(counts.map((c) => [c.couponId!, c._count]))
    return rows.map((r) => this.view(r, byId.get(r.id) ?? 0))
  }

  save(me: StaffActor, id: string | null, b: CouponInputDto | CouponUpdateDto, info: RequestInfo): Promise<CouponDto> {
    if (b.kind === 'PERCENT' && (b.percent == null || b.amountIrr != null)) throw invalid('percent', 'REQUIRED_FOR_PERCENT')
    if (b.kind === 'FIXED' && (b.amountIrr == null || b.percent != null || b.maxDiscountIrr != null)) throw invalid('amountIrr', 'REQUIRED_FOR_FIXED')
    const startsAt = new Date(b.startsAt), endsAt = new Date(b.endsAt)
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) throw invalid('endsAt', 'AFTER_START')
    const data = {
      code: b.code,
      kind: b.kind,
      percent: b.kind === 'PERCENT' ? b.percent! : null,
      amountIrr: b.kind === 'FIXED' ? BigInt(b.amountIrr!) : null,
      minGoodsIrr: BigInt(b.minGoodsIrr ?? '0'),
      maxDiscountIrr: b.kind === 'PERCENT' && b.maxDiscountIrr ? BigInt(b.maxDiscountIrr) : null,
      maxUses: b.maxUses ?? null,
      maxUsesPerCustomer: b.maxUsesPerCustomer ?? null,
      startsAt,
      endsAt,
      isActive: b.isActive,
      note: b.note ?? null,
    }
    return this.db
      .change(async (tx) => {
        const before = id ? await tx.coupon.findUnique({ where: { id } }) : null
        if (id && !before) throw notFound()
        if (id) {
          const { count } = await tx.coupon.updateMany({ where: { id, version: (b as CouponUpdateDto).version }, data: { ...data, version: { increment: 1 } } })
          if (!count) throw stale()
        }
        const row = id ? await tx.coupon.findUniqueOrThrow({ where: { id } }) : await tx.coupon.create({ data })
        const used = await tx.order.count({ where: { couponId: row.id, status: { in: USED_STATUSES } } })
        await this.audit.staff(tx, me, info, {
          action: id ? 'coupon.update' : 'coupon.create',
          entityType: 'coupon',
          entityId: row.id,
          ...(before ? { before: { code: before.code, isActive: before.isActive } } : {}),
          after: { code: row.code, kind: row.kind, isActive: row.isActive },
        })
        return this.view(row, used)
      })
      .catch((e: unknown) => {
        throw orDuplicate(e)
      })
  }

  private view(c: Coupon, usedCount: number): CouponDto {
    return {
      id: c.id,
      code: c.code,
      kind: c.kind as CouponKind,
      percent: c.percent,
      amountIrr: c.amountIrr === null ? null : String(c.amountIrr),
      minGoodsIrr: String(c.minGoodsIrr),
      maxDiscountIrr: c.maxDiscountIrr === null ? null : String(c.maxDiscountIrr),
      maxUses: c.maxUses,
      maxUsesPerCustomer: c.maxUsesPerCustomer,
      startsAt: c.startsAt,
      endsAt: c.endsAt,
      isActive: c.isActive,
      note: c.note,
      usedCount,
      version: c.version,
    }
  }
}
