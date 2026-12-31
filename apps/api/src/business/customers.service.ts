import { Injectable } from '@nestjs/common'
import type { StaffActor } from '../access/access.js'
import { maskPhone, normalisePhone } from '../auth/phone.js'
import { PrismaService } from '../infra/prisma.service.js'
import type { CustomerPageDto, CustomersQueryDto } from './customers.dto.js'

@Injectable()
export class AdminCustomersService {
  constructor(private readonly db: PrismaService) {}

  async list(me: StaffActor, q: CustomersQueryDto): Promise<CustomerPageDto> {
    const pii = me.permissions.has('customers.pii')
    const phone = pii && q.q ? normalisePhone(q.q) : null
    const where = q.q
      ? {
          OR: [
            { firstName: { contains: q.q, mode: 'insensitive' as const } },
            { lastName: { contains: q.q, mode: 'insensitive' as const } },
            ...(phone ? [{ phone }] : []),
          ],
        }
      : {}
    const take = q.pageSize ?? 25
    const [total, rows] = await Promise.all([
      this.db.customer.count({ where }),
      this.db.customer.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take,
        skip: ((q.page ?? 1) - 1) * take,
        include: {
          orders: {
            where: { status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] } },
            select: { totalIrr: true },
          },
        },
      }),
    ])
    return {
      total,
      items: rows.map((c) => {
        const name = [c.firstName, c.lastName].filter(Boolean).join(' ').trim()
        return {
          id: c.id,
          phone: c.phone ? (pii ? c.phone : maskPhone(c.phone)) : '-',
          fullName: name || null,
          status: c.status,
          orderCount: c.orders.length,
          totalSpentIrr: String(c.orders.reduce((n, o) => n + o.totalIrr, 0n)),
          createdAt: c.createdAt,
        }
      }),
    }
  }
}
