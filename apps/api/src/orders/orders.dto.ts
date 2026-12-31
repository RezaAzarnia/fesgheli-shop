import { ApiProperty } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import { Equals, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min } from 'class-validator'
import { Clean, CleanOrNull, Small } from '../catalog/catalog.dto.js'
import { PictureDto } from '../shop/shop.dto.js'
import { CartDto } from './cart.dto.js'
import { PROVINCES } from './delivery.dto.js'
import { OUTCOMES, type Outcome } from './gateway.js'

export const ORDER_STATES = ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'EXPIRED', 'PAYMENT_REVIEW'] as const
export type OrderState = (typeof ORDER_STATES)[number]
const RIALS = { type: String, example: '4500000', description: 'Rials' } as const
const Int = () => Transform(({ value }: { value: unknown }) => (typeof value === 'string' && /^\d{1,6}$/.test(value) ? Number(value) : value))
class PageQueryDto {
  @ApiProperty({ required: false, minimum: 1, maximum: 10_000 }) @IsOptional() @Int() @IsInt() @Min(1) @Max(10_000) page?: number
  @ApiProperty({ required: false, minimum: 1, maximum: 100 }) @IsOptional() @Int() @IsInt() @Min(1) @Max(100) pageSize?: number
}

export class CheckoutQueryDto {
  @ApiProperty({ required: false, format: 'uuid' }) @IsOptional() @Small() @IsUUID() addressId?: string
  @ApiProperty({ required: false, format: 'uuid' }) @IsOptional() @Small() @IsUUID() methodId?: string
  @ApiProperty({ required: false, enum: PROVINCES, description: 'Of an address that is not saved yet' }) @IsOptional() @Clean() @IsIn(PROVINCES) province?: string
  @ApiProperty({ required: false, description: 'Belongs to province' }) @IsOptional() @Clean() @IsString() @MaxLength(60) city?: string
  @ApiProperty({ required: false, description: 'Optional coupon code' }) @IsOptional() @Clean() @IsString() @MaxLength(32) couponCode?: string
}
export class CheckoutMethodDto {
  @ApiProperty() id!: string
  @ApiProperty() name!: string
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty({ ...RIALS, description: 'For this cart: 0 when it is free' }) priceIrr!: string
  @ApiProperty({ ...RIALS, nullable: true }) freeOverIrr!: string | null
}
export class CheckoutDto {
  @ApiProperty({ description: 'false: nothing can be ordered yet, because there is no way to pay or to send' }) open!: boolean
  @ApiProperty({ type: String, nullable: true, example: 'sandbox', description: 'The payment gateway. sandbox: a test, no money moves' }) provider!: string | null
  @ApiProperty({ type: CartDto }) cart!: CartDto
  @ApiProperty({ type: [CheckoutMethodDto], description: 'Those that reach the address or the place; without either none' }) methods!: CheckoutMethodDto[]
  @ApiProperty({ type: String, nullable: true, description: 'Rials. Of the chosen way' }) shippingIrr!: string | null
  @ApiProperty({ type: String, nullable: true, description: 'Rials. What is to be paid; send it back with the order' }) totalIrr!: string | null
  @ApiProperty({ required: false, type: String, nullable: true }) couponCode?: string | null
  @ApiProperty({ required: false, type: String }) couponDiscountIrr?: string
  @ApiProperty({ required: false, type: String, nullable: true }) couponError?: string | null
}
export class PlaceOrderDto {
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() addressId!: string
  @ApiProperty({ format: 'uuid' }) @Small() @IsUUID() methodId!: string
  @ApiProperty({ ...RIALS, description: 'The total the customer saw. Only compared: another one is refused with PRICE_CHANGED' }) @Matches(/^\d{1,15}$/) expectedTotalIrr!: string
  @ApiProperty({ description: 'Must be true' }) @Equals(true) termsAccepted!: boolean
  @ApiProperty({ required: false, description: 'Optional coupon code' }) @IsOptional() @Clean() @IsString() @MaxLength(32) couponCode?: string
}
export class PlacedDto {
  @ApiProperty({ example: 'FES-100001' }) number!: string
  @ApiProperty({ type: String, nullable: true, description: 'Where to pay. null: the gateway could not be reached; ask for it again with …/payment' }) payUrl!: string | null
}
export class OrdersQueryDto extends PageQueryDto {}
export class OrderItemDto {
  @ApiProperty() variantId!: string
  @ApiProperty({ type: String, nullable: true, description: 'null: not in the shop any more' }) slug!: string | null
  @ApiProperty() name!: string
  @ApiProperty() colorName!: string
  @ApiProperty() sizeLabel!: string
  @ApiProperty() qty!: number
  @ApiProperty(RIALS) unitGrossIrr!: string
  @ApiProperty(RIALS) unitPriceIrr!: string
  @ApiProperty(RIALS) lineTotalIrr!: string
  @ApiProperty({ type: PictureDto, nullable: true }) picture!: PictureDto | null
}
export class ShipToDto {
  @ApiProperty() recipient!: string
  @ApiProperty() phone!: string
  @ApiProperty() province!: string
  @ApiProperty() city!: string
  @ApiProperty() street!: string
  @ApiProperty() postalCode!: string
  @ApiProperty({ type: String, nullable: true }) note!: string | null
  @ApiProperty({ type: Number, nullable: true }) lat!: number | null
  @ApiProperty({ type: Number, nullable: true }) lng!: number | null
}
export class StepDto {
  @ApiProperty({ enum: ORDER_STATES }) status!: OrderState
  @ApiProperty() at!: Date
}
export class OrderPaymentDto {
  @ApiProperty() provider!: string
  @ApiProperty({ type: String, nullable: true }) reference!: string | null
  @ApiProperty({ type: String, nullable: true }) maskedPan!: string | null
  @ApiProperty({ type: Date, nullable: true }) paidAt!: Date | null
}
export class OrderCardDto {
  @ApiProperty() number!: string
  @ApiProperty({ enum: ORDER_STATES }) status!: OrderState
  @ApiProperty() placedAt!: Date
  @ApiProperty({ description: 'Pieces' }) count!: number
  @ApiProperty(RIALS) totalIrr!: string
  @ApiProperty({ type: String, nullable: true }) trackingCode!: string | null
  @ApiProperty({ type: [OrderItemDto] }) items!: OrderItemDto[]
  @ApiProperty({ type: ShipToDto }) shipTo!: ShipToDto
}
export class OrderDto extends OrderCardDto {
  @ApiProperty(RIALS) itemsGrossIrr!: string
  @ApiProperty(RIALS) discountIrr!: string
  @ApiProperty({ required: false, ...RIALS }) orderDiscountIrr?: string
  @ApiProperty({ required: false, ...RIALS }) refundedIrr?: string
  @ApiProperty(RIALS) shippingIrr!: string
  @ApiProperty() shippingName!: string
  @ApiProperty({ ...RIALS, description: 'Received and not kept: to be given back' }) refundDueIrr!: string
  @ApiProperty({ description: 'Until then it can be paid' }) payUntil!: Date
  @ApiProperty() canPay!: boolean
  @ApiProperty({ description: 'The gateway was asked and gave no answer: nobody knows whether it was paid' }) awaiting!: boolean
  @ApiProperty({ description: 'A payment page was opened and nothing has been decided on it: it can be gone on with' }) payOpen!: boolean
  @ApiProperty() canCancel!: boolean
  @ApiProperty({ type: OrderPaymentDto, nullable: true, description: 'Only a confirmed one' }) payment!: OrderPaymentDto | null
  @ApiProperty({ type: [StepDto] }) steps!: StepDto[]
}
export class OrderPageDto {
  @ApiProperty({ type: [OrderCardDto] }) items!: OrderCardDto[]
  @ApiProperty() total!: number
}

// staff
export class AdminOrdersQueryDto extends PageQueryDto {
  @ApiProperty({ required: false, enum: ORDER_STATES }) @IsOptional() @IsIn(ORDER_STATES) status?: OrderState
  @ApiProperty({ required: false, description: 'Order number or a part of the recipient; the phone only with customers.pii' }) @IsOptional() @Clean() @IsString() @MaxLength(60) q?: string
  @ApiProperty({ required: false, description: 'Only orders with money to give back' }) @IsOptional() @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value)) @IsBoolean() owed?: boolean
}
export class AdminOrderRowDto {
  @ApiProperty() id!: string
  @ApiProperty() number!: string
  @ApiProperty({ enum: ORDER_STATES }) status!: OrderState
  @ApiProperty() placedAt!: Date
  @ApiProperty() recipient!: string
  @ApiProperty({ description: 'Shortened without customers.pii' }) phone!: string
  @ApiProperty() city!: string
  @ApiProperty() count!: number
  @ApiProperty(RIALS) totalIrr!: string
  @ApiProperty(RIALS) refundDueIrr!: string
}
export class OrderCountDto {
  @ApiProperty({ enum: ORDER_STATES }) status!: OrderState
  @ApiProperty() count!: number
}
export class AdminOrderPageDto {
  @ApiProperty({ type: [AdminOrderRowDto] }) items!: AdminOrderRowDto[]
  @ApiProperty() total!: number
  @ApiProperty({ type: [OrderCountDto], description: 'Of all orders, without the filters' }) counts!: OrderCountDto[]
}
export class AdminItemDto extends OrderItemDto { @ApiProperty() sku!: string }
export class AdminStepDto extends StepDto {
  @ApiProperty({ enum: ['CUSTOMER', 'STAFF', 'SYSTEM'] }) actor!: string
  @ApiProperty({ type: String, nullable: true }) staffName!: string | null
  @ApiProperty({ type: String, nullable: true }) note!: string | null
}
export class AttemptDto {
  @ApiProperty() id!: string
  @ApiProperty() provider!: string
  @ApiProperty({ enum: ['CREATED', 'REDIRECTED', 'SUCCEEDED', 'SURPLUS', 'FAILED', 'CANCELLED'] }) status!: string
  @ApiProperty({ description: 'CANCELLED because the order ended, not by the customer at the gateway: it may still say that somebody paid' }) endedByUs!: boolean
  @ApiProperty(RIALS) amountIrr!: string
  @ApiProperty({ ...RIALS, nullable: true }) receivedIrr!: string | null
  @ApiProperty({ type: String, nullable: true }) reference!: string | null
  @ApiProperty({ type: String, nullable: true }) maskedPan!: string | null
  @ApiProperty({ type: String, nullable: true, enum: ['PAID', 'NOT_PAID', 'PENDING', 'UNKNOWN'] }) lastAnswer!: string | null
  @ApiProperty({ type: Date, nullable: true }) askedAt!: Date | null
  @ApiProperty() createdAt!: Date
}
export class AdminOrderDto extends AdminOrderRowDto {
  @ApiProperty() version!: number
  @ApiProperty({ type: ShipToDto, description: 'Without customers.pii only name, province and city are complete' }) shipTo!: ShipToDto
  @ApiProperty({ type: [AdminItemDto] }) items!: AdminItemDto[]
  @ApiProperty(RIALS) itemsGrossIrr!: string
  @ApiProperty(RIALS) discountIrr!: string
  @ApiProperty({ required: false, ...RIALS }) orderDiscountIrr?: string
  @ApiProperty({ required: false, ...RIALS }) refundedIrr?: string
  @ApiProperty({ required: false, enum: ['ONLINE', 'IN_STORE', 'EXCHANGE'] }) channel?: string
  @ApiProperty(RIALS) shippingIrr!: string
  @ApiProperty() shippingName!: string
  @ApiProperty(RIALS) receivedIrr!: string
  @ApiProperty() payUntil!: Date
  @ApiProperty({ type: Date, nullable: true }) paidAt!: Date | null
  @ApiProperty({ type: String, nullable: true }) trackingCode!: string | null
  @ApiProperty({ type: [AdminStepDto] }) steps!: AdminStepDto[]
  @ApiProperty({ type: [AttemptDto], nullable: true, description: 'null without payments.read' }) payments!: AttemptDto[] | null
}
class VersionDto { @ApiProperty({ description: 'The version that was being looked at' }) @IsInt() @Min(1) version!: number }
export const STAFF_STEPS = ['PROCESSING', 'SHIPPED', 'DELIVERED'] as const
export class OrderStepDto extends VersionDto {
  @ApiProperty({ enum: STAFF_STEPS }) @IsIn(STAFF_STEPS) to!: (typeof STAFF_STEPS)[number]
  @ApiProperty({ required: false, type: String, nullable: true, description: 'With SHIPPED; may be added or corrected by sending SHIPPED again' }) @IsOptional() @CleanOrNull() @IsString() @Length(3, 60) trackingCode?: string | null
}
export class OrderCancelDto extends VersionDto {
  @ApiProperty({ description: 'For the staff; the customer does not see it' }) @Clean() @IsString() @Length(3, 300) reason!: string
  @ApiProperty({ required: false, description: 'Cancel although the gateway gives no answer about the payment' }) @IsOptional() @IsBoolean() withoutAnswer?: boolean
}
export class OrderAcceptDto extends VersionDto {}

// test gateway
export class TestPaymentDto {
  @ApiProperty(RIALS) amountIrr!: string
  @ApiProperty() orderNumber!: string
  @ApiProperty() outcome!: string
  @ApiProperty() open!: boolean
}
export class TestOutcomeDto { @ApiProperty({ enum: OUTCOMES, description: 'SILENT: the gateway gives no answer from now on' }) @IsIn(OUTCOMES) outcome!: Outcome }
