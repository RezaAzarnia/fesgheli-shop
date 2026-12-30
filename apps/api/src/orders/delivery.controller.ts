import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common'
import { ApiCookieAuth, ApiCreatedResponse, ApiDefaultResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { type CustomerActor, CustomerOnly, Info, Me, MeStaff, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { AddressDto, AddressInputDto, ShippingDto, ShippingInputDto, ShippingUpdateDto } from './delivery.dto.js'
import { DeliveryService } from './delivery.service.js'

/** Every question names the customer, so the address of somebody else is simply not found. */
@ApiTags('customer account')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@CustomerOnly()
@Controller({ path: 'me/addresses', version: '1' })
export class AddressesController {
  constructor(private readonly delivery: DeliveryService) {}

  @Get() @ApiOkResponse({ type: [AddressDto] })
  list(@Me() me: CustomerActor): Promise<AddressDto[]> { return this.delivery.addresses(me.id) }
  @Post() @ApiCreatedResponse({ type: AddressDto })
  add(@Me() me: CustomerActor, @Body() b: AddressInputDto): Promise<AddressDto> { return this.delivery.saveAddress(me.id, null, b) }
  @Put(':id') @ApiOkResponse({ type: AddressDto })
  change(@Me() me: CustomerActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: AddressInputDto): Promise<AddressDto> { return this.delivery.saveAddress(me.id, id.toLowerCase(), b) }
  @Delete(':id') @HttpCode(204) @ApiNoContentResponse()
  remove(@Me() me: CustomerActor, @Param('id', ParseUUIDPipe) id: string): Promise<void> { return this.delivery.deleteAddress(me.id, id) }
}

@ApiTags('orders')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin/shipping-methods', version: '1' })
export class ShippingController {
  constructor(private readonly delivery: DeliveryService) {}

  @Get() @Staff('orders.read') @ApiOkResponse({ type: [ShippingDto] })
  list(): Promise<ShippingDto[]> { return this.delivery.methods() }
  /** Never deleted, only switched off: orders name them. */
  @Post() @Staff('settings.write') @ApiCreatedResponse({ type: ShippingDto })
  add(@MeStaff() me: StaffActor, @Body() b: ShippingInputDto, @Info() info: RequestInfo): Promise<ShippingDto> { return this.delivery.saveMethod(me, null, b, info) }
  @Put(':id') @Staff('settings.write') @ApiOkResponse({ type: ShippingDto })
  change(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe) id: string, @Body() b: ShippingUpdateDto, @Info() info: RequestInfo): Promise<ShippingDto> { return this.delivery.saveMethod(me, id, b, info) }
}
