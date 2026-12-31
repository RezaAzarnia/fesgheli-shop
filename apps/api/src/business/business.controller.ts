import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common'
import { ApiCookieAuth, ApiCreatedResponse, ApiDefaultResponse, ApiHeader, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Info, MeStaff, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { ExpensesService } from './expenses.service.js'
import { ExpenseDto, ExpenseInputDto, ExpensePageDto, ExpensesQueryDto, ExpenseUpdateDto, ExpenseVoidDto, GoodsItemDto, GoodsQueryDto, PurchaseDto, PurchaseInputDto, PurchasePageDto, PurchasesQueryDto, ReasonDto, SupplierDto, SupplierInputDto, SupplierUpdateDto } from './purchases.dto.js'
import { PurchasesService } from './purchases.service.js'

const KEY = { name: 'Idempotency-Key', required: true, description: 'A new UUID for each entry; the same one when it is sent again' }

@ApiTags('daily business')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin', version: '1' })
export class BusinessController {
  constructor(private readonly purchases: PurchasesService, private readonly expenses: ExpensesService) {}

  @Get('goods') @Staff('catalog.read') @ApiOkResponse({ type: [GoodsItemDto] })
  goods(@MeStaff() me: StaffActor, @Query() q: GoodsQueryDto): Promise<GoodsItemDto[]> { return this.purchases.goods(me, q) }

  @Get('suppliers') @Staff('purchases.manage') @ApiOkResponse({ type: [SupplierDto] })
  suppliers(): Promise<SupplierDto[]> { return this.purchases.suppliers() }
  /** Never deleted, only switched off: purchases name them. */
  @Post('suppliers') @Staff('purchases.manage') @ApiCreatedResponse({ type: SupplierDto })
  addSupplier(@MeStaff() me: StaffActor, @Body() b: SupplierInputDto, @Info() info: RequestInfo): Promise<SupplierDto> { return this.purchases.saveSupplier(me, null, b, info) }
  @Put('suppliers/:id') @Staff('purchases.manage') @ApiOkResponse({ type: SupplierDto })
  changeSupplier(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: SupplierUpdateDto, @Info() info: RequestInfo): Promise<SupplierDto> { return this.purchases.saveSupplier(me, id, b, info) }

  @Get('purchases') @Staff('purchases.manage') @ApiOkResponse({ type: PurchasePageDto })
  list(@MeStaff() me: StaffActor, @Query() q: PurchasesQueryDto): Promise<PurchasePageDto> { return this.purchases.list(me, q) }
  @Get('purchases/:id') @Staff('purchases.manage') @ApiOkResponse({ type: PurchaseDto })
  one(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string): Promise<PurchaseDto> { return this.purchases.one(me, id) }
  @Post('purchases') @HttpCode(200) @Staff('purchases.manage') @ApiHeader(KEY) @ApiOkResponse({ type: PurchaseDto })
  record(@MeStaff() me: StaffActor, @Headers('idempotency-key') key: string | undefined, @Body() b: PurchaseInputDto, @Info() info: RequestInfo): Promise<PurchaseDto> { return this.purchases.record(me, key, b, info) }
  @Post('purchases/:id/void') @HttpCode(200) @Staff('purchases.manage') @ApiOkResponse({ type: PurchaseDto })
  void(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: ReasonDto, @Info() info: RequestInfo): Promise<PurchaseDto> { return this.purchases.void(me, id, b.reason, info) }

  @Get('expenses') @Staff('expenses.manage') @ApiOkResponse({ type: ExpensePageDto })
  expenseList(@Query() q: ExpensesQueryDto): Promise<ExpensePageDto> { return this.expenses.list(q) }
  @Post('expenses') @HttpCode(200) @Staff('expenses.manage') @ApiHeader(KEY) @ApiOkResponse({ type: ExpenseDto })
  spend(@MeStaff() me: StaffActor, @Headers('idempotency-key') key: string | undefined, @Body() b: ExpenseInputDto, @Info() info: RequestInfo): Promise<ExpenseDto> { return this.expenses.record(me, key, b, info) }
  @Put('expenses/:id') @Staff('expenses.manage') @ApiOkResponse({ type: ExpenseDto })
  correct(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: ExpenseUpdateDto, @Info() info: RequestInfo): Promise<ExpenseDto> { return this.expenses.correct(me, id, b, info) }
  @Post('expenses/:id/void') @HttpCode(200) @Staff('expenses.manage') @ApiOkResponse({ type: ExpenseDto })
  voidExpense(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: ExpenseVoidDto, @Info() info: RequestInfo): Promise<ExpenseDto> { return this.expenses.void(me, id, b, info) }
}
