import { Body, Controller, Get, Headers, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common'
import { ApiCookieAuth, ApiDefaultResponse, ApiHeader, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { type CustomerActor, CustomerOnly, Info, Me, MeStaff, Public, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { AppError } from '../common/problem.js'
import { RateLimit } from '../rate-limit/rate-limit.guard.js'
import { type Gateway, GATEWAY, TestGateway } from './gateway.js'
import { AdminOrderDto, AdminOrderPageDto, AdminOrdersQueryDto, CheckoutDto, CheckoutQueryDto, OrderAcceptDto, OrderCancelDto, OrderDto, OrderPageDto, OrdersQueryDto, OrderStepDto, PlacedDto, PlaceOrderDto, TestOutcomeDto, TestPaymentDto } from './orders.dto.js'
import { OrdersService } from './orders.service.js'

const id = () => Param('id', ParseUUIDPipe)
/** Every one of these may ask the gateway, which costs time and is seen by the payment company. */
const ASKS = { name: 'payment', limit: 60, windowMs: 60_000 }

/** Rules, states and errors: docs/modules/orders.md. */
@ApiTags('checkout')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@CustomerOnly()
@Controller({ version: '1' })
export class CheckoutController {
  constructor(private readonly orders: OrdersService) {}

  @Get('checkout') @ApiOkResponse({ type: CheckoutDto })
  quote(@Me() me: CustomerActor, @Query() q: CheckoutQueryDto): Promise<CheckoutDto> { return this.orders.checkout(me.id, q) }
  /** The goods are those of the customer's cart on the server. The same key again gives the same order. */
  @Post('checkout/orders') @HttpCode(200) @RateLimit({ name: 'order', limit: 30, windowMs: 60_000 }) @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'A new UUID for each order, kept when the request is sent again' }) @ApiOkResponse({ type: PlacedDto })
  place(@Me() me: CustomerActor, @Headers('idempotency-key') key: string | undefined, @Body() b: PlaceOrderDto, @Info() info: RequestInfo): Promise<PlacedDto> { return this.orders.place(me.id, key, b, info) }

  @Get('me/orders') @ApiOkResponse({ type: OrderPageDto })
  list(@Me() me: CustomerActor, @Query() q: OrdersQueryDto): Promise<OrderPageDto> { return this.orders.mine(me.id, q) }
  @Get('me/orders/:number') @ApiOkResponse({ type: OrderDto })
  one(@Me() me: CustomerActor, @Param('number') number: string): Promise<OrderDto> { return this.orders.one(me.id, number) }
  @Post('me/orders/:number/payment') @HttpCode(200) @RateLimit(ASKS) @ApiOkResponse({ type: PlacedDto })
  pay(@Me() me: CustomerActor, @Param('number') number: string): Promise<PlacedDto> { return this.orders.payMine(me.id, number) }
  /** Asks the gateway. Coming back from it proves nothing. */
  @Post('me/orders/:number/payment/check') @HttpCode(200) @RateLimit(ASKS) @ApiOkResponse({ type: OrderDto })
  check(@Me() me: CustomerActor, @Param('number') number: string): Promise<OrderDto> { return this.orders.checkMine(me.id, number) }
  @Post('me/orders/:number/cancel') @HttpCode(200) @RateLimit(ASKS) @ApiOkResponse({ type: OrderDto })
  cancel(@Me() me: CustomerActor, @Param('number') number: string): Promise<OrderDto> { return this.orders.cancelMine(me.id, number) }
}

/** The page of the test gateway. Without PAYMENT_PROVIDER=sandbox, which production refuses, it does not exist. */
@ApiTags('checkout')
@ApiDefaultResponse({ type: ProblemDto })
@Public()
@Controller({ path: 'payments/test-gateway', version: '1' })
export class TestGatewayController {
  constructor(@Inject(GATEWAY) private readonly gateway: Gateway | null) {}
  private get bank(): TestGateway { if (this.gateway instanceof TestGateway) return this.gateway; throw new AppError(404, 'NOT_FOUND', 'Not found') }

  @Get(':token') @ApiOkResponse({ type: TestPaymentDto })
  show(@Param('token') token: string): Promise<TestPaymentDto> { return this.bank.page(token) }
  @Post(':token') @HttpCode(204) @RateLimit(ASKS) @ApiNoContentResponse()
  decide(@Param('token') token: string, @Body() b: TestOutcomeDto): Promise<void> { return this.bank.decide(token, b.outcome) }
}

@ApiTags('orders')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin/orders', version: '1' })
export class AdminOrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Get() @Staff('orders.read') @ApiOkResponse({ type: AdminOrderPageDto })
  list(@MeStaff() me: StaffActor, @Query() q: AdminOrdersQueryDto): Promise<AdminOrderPageDto> { return this.orders.list(me, q) }
  @Get(':id') @Staff('orders.read') @ApiOkResponse({ type: AdminOrderDto })
  one(@MeStaff() me: StaffActor, @id() orderId: string): Promise<AdminOrderDto> { return this.orders.detail(me, orderId) }
  @Post(':id/steps') @HttpCode(200) @Staff('orders.fulfil', { also: 'orders.read' }) @ApiOkResponse({ type: AdminOrderDto })
  step(@MeStaff() me: StaffActor, @id() orderId: string, @Body() b: OrderStepDto, @Info() info: RequestInfo): Promise<AdminOrderDto> { return this.orders.advance(me, orderId, b, info) }
  @Post(':id/cancel') @HttpCode(200) @Staff('orders.cancel', { also: 'orders.read' }) @ApiOkResponse({ type: AdminOrderDto })
  cancel(@MeStaff() me: StaffActor, @id() orderId: string, @Body() b: OrderCancelDto, @Info() info: RequestInfo): Promise<AdminOrderDto> { return this.orders.cancel(me, orderId, b, info) }
  @Post(':id/accept') @HttpCode(200) @Staff('orders.cancel', { also: 'orders.read' }) @ApiOkResponse({ type: AdminOrderDto })
  accept(@MeStaff() me: StaffActor, @id() orderId: string, @Body() b: OrderAcceptDto, @Info() info: RequestInfo): Promise<AdminOrderDto> { return this.orders.accept(me, orderId, b, info) }
  @Post(':id/payment/check') @HttpCode(200) @Staff('payments.read', { also: 'orders.read' }) @ApiOkResponse({ type: AdminOrderDto })
  check(@MeStaff() me: StaffActor, @id() orderId: string): Promise<AdminOrderDto> { return this.orders.recheck(me, orderId) }
}
