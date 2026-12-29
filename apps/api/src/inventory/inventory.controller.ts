import { Body, Controller, Get, Headers, HttpCode, Post, Put, Query } from '@nestjs/common'
import { ApiCookieAuth, ApiDefaultResponse, ApiHeader, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Info, MeStaff, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { AdjustedDto, AdjustmentDto, CountDto, CountedDto, MovementPageDto, MovementQueryDto, StockPageDto, StockQueryDto, ThresholdsDto } from './inventory.dto.js'
import { InventoryService } from './inventory.service.js'

/** Rules and errors: docs/modules/inventory.md. */
@ApiTags('inventory')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin/inventory', version: '1' })
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get() @Staff('inventory.read') @ApiOkResponse({ type: StockPageDto })
  list(@Query() q: StockQueryDto): Promise<StockPageDto> { return this.inventory.list(q) }
  @Get('movements') @Staff('inventory.read') @ApiOkResponse({ type: MovementPageDto })
  movements(@Query() q: MovementQueryDto): Promise<MovementPageDto> { return this.inventory.movements(q) }
  /** All lines or none. The same key again changes nothing and gives the same answer. */
  @Post('adjustments') @HttpCode(200) @Staff('inventory.adjust') @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'A new UUID for each change, kept when the request is sent again' }) @ApiOkResponse({ type: AdjustedDto })
  adjust(@MeStaff() me: StaffActor, @Headers('idempotency-key') key: string | undefined, @Body() b: AdjustmentDto, @Info() info: RequestInfo): Promise<AdjustedDto> { return this.inventory.adjust(me, key, b, info) }
  /** Lines whose stock moved meanwhile come back, the others are done. The same key again changes nothing. */
  @Post('counts') @HttpCode(200) @Staff('inventory.adjust') @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'A new UUID for each count, kept when the request is sent again' }) @ApiOkResponse({ type: CountedDto })
  count(@MeStaff() me: StaffActor, @Headers('idempotency-key') key: string | undefined, @Body() b: CountDto, @Info() info: RequestInfo): Promise<CountedDto> { return this.inventory.count(me, key, b, info) }
  @Put('thresholds') @Staff('inventory.adjust') @ApiOkResponse({ type: StockPageDto })
  thresholds(@MeStaff() me: StaffActor, @Body() b: ThresholdsDto, @Info() info: RequestInfo): Promise<StockPageDto> { return this.inventory.setThresholds(me, b, info) }
}
