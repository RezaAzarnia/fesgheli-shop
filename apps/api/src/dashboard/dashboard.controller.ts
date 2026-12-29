import { Controller, Get, Injectable } from '@nestjs/common'
import { ApiCookieAuth, ApiDefaultResponse, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger'
import { MeStaff, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { PrismaService } from '../infra/prisma.service.js'
import { STATE } from '../inventory/ledger.js'

class GoodsDto {
  @ApiProperty() published!: number
  @ApiProperty() draft!: number
  @ApiProperty() archived!: number
}
class StockDayDto {
  @ApiProperty({ example: '2026-12-29', description: 'A day in Tehran' }) date!: string
  @ApiProperty() in!: number
  @ApiProperty() out!: number
}
class StockShareDto {
  @ApiProperty({ type: String, nullable: true, description: 'A main category; null: goods without one' }) name!: string | null
  @ApiProperty() onHand!: number
}
class StockNumbersDto {
  @ApiProperty({ description: 'Of all goods that are not archived' }) onHand!: number
  @ApiProperty({ description: 'Variants that are for sale, by the state of the store room' }) low!: number
  @ApiProperty() out!: number
  @ApiProperty({ description: 'Of those that are out: nobody has entered a number yet' }) uncounted!: number
  @ApiProperty({ type: [StockDayDto], description: 'The last thirty days, the oldest first' }) days!: StockDayDto[]
  @ApiProperty({ type: [StockShareDto] }) categories!: StockShareDto[]
}
class DashboardDto {
  @ApiProperty({ type: GoodsDto }) products!: GoodsDto
  @ApiProperty({ type: StockNumbersDto, nullable: true, description: 'Only with inventory.read' }) stock!: StockNumbersDto | null
}

/** Counted at the moment of asking: a small shop needs no stored figures that could be wrong. No money here before there are sales. */
@Injectable()
export class DashboardService {
  constructor(private readonly db: PrismaService) {}

  async numbers(me: StaffActor): Promise<DashboardDto> {
    const [goods, stock] = await Promise.all([this.db.product.groupBy({ by: ['status'], _count: true }), me.permissions.has('inventory.read') ? this.stock() : null])
    const of = (s: string) => goods.find((g) => g.status === s)?._count ?? 0
    return { products: { published: of('PUBLISHED'), draft: of('DRAFT'), archived: of('ARCHIVED') }, stock }
  }

  private async stock(): Promise<StockNumbersDto> {
    const [[sum], days, categories] = await Promise.all([
      this.db.$queryRaw<Omit<StockNumbersDto, 'days' | 'categories'>[]>`
        SELECT coalesce(sum(s.on_hand), 0)::int AS "onHand", count(*) FILTER (WHERE sale AND ${STATE} = 'LOW')::int AS low, count(*) FILTER (WHERE sale AND ${STATE} = 'OUT')::int AS out,
          count(*) FILTER (WHERE sale AND ${STATE} = 'OUT' AND s.counted_at IS NULL AND NOT EXISTS (SELECT 1 FROM inventory_movements m WHERE m.variant_id = s.variant_id))::int AS uncounted
        FROM stock_levels s JOIN product_variants v ON v.id = s.variant_id JOIN products p ON p.id = v.product_id, LATERAL (SELECT p.status = 'PUBLISHED' AND v.is_active AS sale) x WHERE p.status <> 'ARCHIVED'`,
      this.db.$queryRaw<StockDayDto[]>`
        SELECT to_char(d, 'YYYY-MM-DD') AS date, coalesce(sum(m.delta) FILTER (WHERE m.delta > 0), 0)::int AS in, coalesce(-sum(m.delta) FILTER (WHERE m.delta < 0), 0)::int AS out
        FROM generate_series((now() AT TIME ZONE 'Asia/Tehran')::date - 29, (now() AT TIME ZONE 'Asia/Tehran')::date, interval '1 day') d
        LEFT JOIN inventory_movements m ON m.created_at >= d::timestamp AT TIME ZONE 'Asia/Tehran' AND m.created_at < (d + interval '1 day')::timestamp AT TIME ZONE 'Asia/Tehran' GROUP BY d ORDER BY d`,
      this.db.$queryRaw<StockShareDto[]>`
        SELECT coalesce(top.name, c.name) AS name, sum(s.on_hand)::int AS "onHand" FROM stock_levels s JOIN product_variants v ON v.id = s.variant_id JOIN products p ON p.id = v.product_id
        LEFT JOIN categories c ON c.id = p.primary_category_id LEFT JOIN categories top ON top.id = c.parent_id WHERE p.status <> 'ARCHIVED' GROUP BY 1 HAVING sum(s.on_hand) > 0 ORDER BY 2 DESC, 1`,
    ])
    return { ...sum!, days, categories }
  }
}

@ApiTags('dashboard')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin', version: '1' })
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('dashboard') @Staff('dashboard.read') @ApiOkResponse({ type: DashboardDto })
  get(@MeStaff() me: StaffActor): Promise<DashboardDto> { return this.dashboard.numbers(me) }
}
