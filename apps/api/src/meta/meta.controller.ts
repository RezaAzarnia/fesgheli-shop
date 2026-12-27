import { Controller, Get } from '@nestjs/common'
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger'

class MetaDto {
  @ApiProperty({ example: 'fesgheli-api' }) name!: string
  @ApiProperty({ example: '1' }) apiVersion!: string
}

/** First versioned route: proves /api/v1 routing. Business modules start in Phase 2. */
@ApiTags('meta')
@Controller({ path: 'meta', version: '1' })
export class MetaController {
  @Get()
  @ApiOkResponse({ type: MetaDto })
  get(): MetaDto {
    return { name: 'fesgheli-api', apiVersion: '1' }
  }
}
