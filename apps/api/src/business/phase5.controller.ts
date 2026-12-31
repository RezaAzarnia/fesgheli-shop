import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Res } from '@nestjs/common'
import { ApiCookieAuth, ApiCreatedResponse, ApiDefaultResponse, ApiHeader, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import { Info, MeStaff, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { XLSX } from '../excel/workbook.js'
import { CouponDto, CouponInputDto, CouponUpdateDto } from './coupons.dto.js'
import { CouponsService } from './coupons.service.js'
import { CustomerPageDto, CustomersQueryDto } from './customers.dto.js'
import { AdminCustomersService } from './customers.service.js'
import { InStoreQueryDto, InStoreSaleDto, InStoreSaleInputDto, InStoreSalePageDto, InStoreVoidDto } from './in-store.dto.js'
import { InStoreSalesService } from './in-store.service.js'
import { SmsOverviewDto, SmsTemplateDto, SmsTemplateUpdateDto } from './order-sms.dto.js'
import { OrderSmsService } from './order-sms.service.js'
import { ReportQueryDto, SalesReportDto } from './reports.dto.js'
import { ReportsService } from './reports.service.js'
import { ExchangeInputDto, ExchangeResultDto, RefundDto, RefundInputDto, ReturnDecisionDto, ReturnDto, ReturnInputDto, ReturnPageDto, ReturnsQueryDto } from './returns.dto.js'
import { ReturnsService } from './returns.service.js'

const KEY = { name: 'Idempotency-Key', required: true, description: 'A new UUID for each entry; the same one when it is sent again' }

@ApiTags('daily business')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin', version: '1' })
export class Phase5Controller {
  constructor(
    private readonly coupons: CouponsService,
    private readonly inStore: InStoreSalesService,
    private readonly returns: ReturnsService,
    private readonly reports: ReportsService,
    private readonly sms: OrderSmsService,
    private readonly customers: AdminCustomersService,
  ) {}

  // Coupons
  @Get('coupons') @Staff('coupons.manage') @ApiOkResponse({ type: [CouponDto] })
  listCoupons(): Promise<CouponDto[]> { return this.coupons.list() }
  @Post('coupons') @Staff('coupons.manage') @ApiCreatedResponse({ type: CouponDto })
  addCoupon(@MeStaff() me: StaffActor, @Body() b: CouponInputDto, @Info() info: RequestInfo): Promise<CouponDto> { return this.coupons.save(me, null, b, info) }
  @Put('coupons/:id') @Staff('coupons.manage') @ApiOkResponse({ type: CouponDto })
  changeCoupon(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: CouponUpdateDto, @Info() info: RequestInfo): Promise<CouponDto> { return this.coupons.save(me, id, b, info) }

  // In-store sales
  @Get('in-store-sales') @Staff('orders.read') @ApiOkResponse({ type: InStoreSalePageDto })
  listInStore(@Query() q: InStoreQueryDto): Promise<InStoreSalePageDto> { return this.inStore.list(q) }
  @Post('in-store-sales') @HttpCode(200) @Staff('orders.create') @ApiHeader(KEY) @ApiOkResponse({ type: InStoreSaleDto })
  recordInStore(@MeStaff() me: StaffActor, @Headers('idempotency-key') key: string | undefined, @Body() b: InStoreSaleInputDto, @Info() info: RequestInfo): Promise<InStoreSaleDto> { return this.inStore.record(me, key, b, info) }
  @Post('in-store-sales/:id/void') @HttpCode(200) @Staff('orders.cancel') @ApiOkResponse({ type: InStoreSaleDto })
  voidInStore(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: InStoreVoidDto, @Info() info: RequestInfo): Promise<InStoreSaleDto> { return this.inStore.void(me, id, b, info) }

  // Returns and refunds
  @Get('returns') @Staff('returns.manage') @ApiOkResponse({ type: ReturnPageDto })
  listReturns(@Query() q: ReturnsQueryDto): Promise<ReturnPageDto> { return this.returns.list(q) }
  @Post('returns') @HttpCode(200) @Staff('returns.manage') @ApiHeader(KEY) @ApiOkResponse({ type: ReturnDto })
  requestReturn(@MeStaff() me: StaffActor, @Headers('idempotency-key') key: string | undefined, @Body() b: ReturnInputDto, @Info() info: RequestInfo): Promise<ReturnDto> { return this.returns.request(me, key, b, info) }
  @Post('returns/:id/decide') @HttpCode(200) @Staff('returns.manage') @ApiOkResponse({ type: ReturnDto })
  decideReturn(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: ReturnDecisionDto, @Info() info: RequestInfo): Promise<ReturnDto> { return this.returns.decide(me, id, b, info) }
  @Post('returns/:id/exchange') @HttpCode(200) @Staff('returns.manage', { also: 'orders.create' }) @ApiHeader(KEY) @ApiOkResponse({ type: ExchangeResultDto })
  exchangeReturn(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Headers('idempotency-key') key: string | undefined, @Body() b: ExchangeInputDto, @Info() info: RequestInfo): Promise<ExchangeResultDto> { return this.returns.exchange(me, id, key, b, info) }
  @Get('refunds') @Staff('payments.read') @ApiOkResponse({ type: [RefundDto] })
  listRefunds(@Query('orderId') orderId?: string): Promise<RefundDto[]> { return this.returns.refunds(orderId) }
  @Post('refunds') @HttpCode(200) @Staff('refunds.approve') @ApiHeader(KEY) @ApiOkResponse({ type: RefundDto })
  recordRefund(@MeStaff() me: StaffActor, @Headers('idempotency-key') key: string | undefined, @Body() b: RefundInputDto, @Info() info: RequestInfo): Promise<RefundDto> { return this.returns.refund(me, key, b, info) }

  // Reports and Excel export
  @Get('reports/sales') @Staff('reports.read') @ApiOkResponse({ type: SalesReportDto })
  salesReport(@MeStaff() me: StaffActor, @Query() q: ReportQueryDto): Promise<SalesReportDto> { return this.reports.sales(me, q) }
  @Get('reports/sales/export') @Staff('reports.export')
  async exportReport(@MeStaff() me: StaffActor, @Query() q: ReportQueryDto, @Res() res: Response): Promise<void> {
    const { file, filename } = await this.reports.exportExcel(me, q)
    res.setHeader('Content-Type', XLSX)
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    res.send(file)
  }

  // Order SMS templates & delivery log
  @Get('sms') @Staff('messages.manage') @ApiOkResponse({ type: SmsOverviewDto })
  smsOverview(): Promise<SmsOverviewDto> { return this.sms.overview() }
  @Put('sms/templates/:event') @Staff('messages.manage') @ApiOkResponse({ type: SmsTemplateDto })
  updateSmsTemplate(@MeStaff() me: StaffActor, @Param('event') event: string, @Body() b: SmsTemplateUpdateDto, @Info() info: RequestInfo): Promise<SmsTemplateDto> { return this.sms.updateTemplate(me, event, b, info) }

  // Customers list
  @Get('customers') @Staff('customers.read') @ApiOkResponse({ type: CustomerPageDto })
  listCustomers(@MeStaff() me: StaffActor, @Query() q: CustomersQueryDto): Promise<CustomerPageDto> { return this.customers.list(me, q) }
}
