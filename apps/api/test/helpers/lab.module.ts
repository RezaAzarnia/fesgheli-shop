import { Body, Controller, Get, HttpCode, Logger, Module, Post, Query } from '@nestjs/common'
import { Type } from 'class-transformer'
import { ArrayMaxSize, IsArray, IsInt, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator'
import { Public } from '../../src/access/access.js'
import { PrismaService } from '../../src/infra/prisma.service.js'
import { RateLimit } from '../../src/rate-limit/rate-limit.guard.js'

class LabItem {
  @IsUUID() variantId!: string
  @IsInt() @Min(1) @Max(20) qty!: number
}
class LabOrder {
  @IsString() @MaxLength(50) note!: string
  @IsArray() @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => LabItem) items!: LabItem[]
}

/** Routes that exist only in tests: Phase 1 has no business endpoint to attack yet. */
@Public()
@Controller({ path: 'lab', version: '1' })
class LabController {
  constructor(private readonly db: PrismaService) {}
  @Post('order') @HttpCode(200) order(@Body() body: LabOrder) { return body }
  @Get('crash') crash() { throw new Error('connect failed postgresql://user:hunter2hunter2@db:5432/x at /srv/app/secret.ts') }
  /** Every careless way to log something: none of it may reach the log. */
  @Get('leak') leak() {
    const log = new Logger('Lab')
    const err = new Error('provider said: receptor 98912 345 6789, token=LEAKVALUE, کد ۶۵۴۳۲۱', { cause: new Error('Authorization: Bearer LEAKVALUE') })
    log.error(err); log.error({ err }); log.error({ err }, 'sent to ۰۹۱۲۳۴۵۶۷۸۹'); log.warn({ headers: { cookie: 'LEAKVALUE' }, accessToken: 'LEAKVALUE', password: 'LEAKVALUE', to: 989123456789 })
    log.log('refresh_token=LEAKVALUE for %s', '+98 912 345 6789')
    throw err
  }
  @Get('db-error') async dbError() { await this.db.$queryRaw`SELECT * FROM table_that_does_not_exist` }
  @Get('slow') slow() { return new Promise((r) => setTimeout(r, 5_000, { done: true }).unref()) }
  @Get('search') async search(@Query('q') q: string) { return { rows: await this.db.$queryRaw<unknown[]>`SELECT id, name FROM provinces WHERE name = ${String(q)}` } }
  @Get('sensitive') @RateLimit({ name: 'lab', limit: 3, windowMs: 60_000 }) sensitive() { return { ok: true } }
}

@Module({ controllers: [LabController] })
export class LabModule {}
