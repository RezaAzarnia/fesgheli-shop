import { Controller, Get, Res, VERSION_NEUTRAL } from '@nestjs/common'
import { ApiOkResponse, ApiProperty, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import { Public } from '../access/access.js'
import { PrismaService } from '../infra/prisma.service.js'
import { RedisService } from '../infra/redis.service.js'

class LiveDto {
  @ApiProperty({ example: 'ok' }) status!: string
}
class ReadyDto {
  @ApiProperty({ enum: ['ok', 'unavailable'] }) status!: string
  @ApiProperty({ enum: ['up', 'down'] }) database!: string
  @ApiProperty({ enum: ['up', 'down'] }) redis!: string
}

@ApiTags('health')
@Public()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(private readonly db: PrismaService, private readonly redis: RedisService) {}

  /** The process answers. Does not look at dependencies, so an outage does not cause restarts. */
  @Get('live')
  @ApiOkResponse({ type: LiveDto })
  live(): LiveDto {
    return { status: 'ok' }
  }

  /** The API can serve customers. No host names, versions or error text. */
  @Get('ready')
  @ApiOkResponse({ type: ReadyDto })
  @ApiServiceUnavailableResponse({ type: ReadyDto })
  async ready(@Res({ passthrough: true }) res: Response): Promise<ReadyDto> {
    const up = (p: Promise<void>) => Promise.race([p.then(() => 'up'), new Promise<string>((r) => setTimeout(r, 3_000, 'down').unref())]).catch(() => 'down')
    const [database, redis] = await Promise.all([up(this.db.check()), up(this.redis.check())])
    const ok = database === 'up' && redis === 'up'
    if (!ok) res.status(503)
    return { status: ok ? 'ok' : 'unavailable', database, redis }
  }
}
