import { Controller, Get } from '@nestjs/common'
import { Public } from '../access/access.js'
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger'

class MetaDto {
  @ApiProperty({ example: 'fesgheli-api' }) name!: string
  @ApiProperty({ example: '1' }) apiVersion!: string
}

/** Proves /api/v1 routing. */
@ApiTags('meta')
@Public()
@Controller({ path: 'meta', version: '1' })
export class MetaController {
  @Get()
  @ApiOkResponse({ type: MetaDto })
  get(): MetaDto {
    return { name: 'fesgheli-api', apiVersion: '1' }
  }
}
