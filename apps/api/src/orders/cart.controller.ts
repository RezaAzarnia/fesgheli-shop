import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put, Req, Res } from '@nestjs/common'
import { ApiDefaultResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import type { Response } from 'express'
import { type AppRequest, MaybeCustomer } from '../access/access.js'
import { clearExtraCookie, readExtraCookie, setExtraCookie } from '../access/cookies.js'
import { ProblemDto } from '../common/problem.dto.js'
import { RateLimit } from '../rate-limit/rate-limit.guard.js'
import { CartDto, QtyDto } from './cart.dto.js'
import { CART, CartService, type Visitor } from './cart.service.js'

/** For guests and customers. A row is made only by the first line, so looking costs nothing. Rules: docs/modules/orders.md. */
@ApiTags('cart')
@ApiDefaultResponse({ type: ProblemDto })
@MaybeCustomer()
@Controller({ path: 'cart', version: '1' })
export class CartController {
  constructor(private readonly cart: CartService) {}

  @Get() @ApiOkResponse({ type: CartDto })
  async show(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response): Promise<CartDto> { return this.cart.show(await this.visitor(req, res)) }

  @Put('items/:variantId') @RateLimit({ name: 'cart', limit: 120, windowMs: 60_000 }) @ApiOkResponse({ type: CartDto })
  async put(@Param('variantId', ParseUUIDPipe) id: string, @Body() b: QtyDto, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response): Promise<CartDto> {
    const v = await this.visitor(req, res), { cart, token } = await this.cart.put(v, id.toLowerCase(), b.qty), keep = token ?? (v.customerId ? null : v.token)
    if (keep) setExtraCookie(res, 'cart', keep, CART.guestDays) // counted from the last change
    return cart
  }

  @Delete('items/:variantId') @RateLimit({ name: 'cart', limit: 120, windowMs: 60_000 }) @ApiOkResponse({ type: CartDto })
  async remove(@Param('variantId', ParseUUIDPipe) id: string, @Req() req: AppRequest, @Res({ passthrough: true }) res: Response): Promise<CartDto> { return this.cart.remove(await this.visitor(req, res), id.toLowerCase()) }

  /** The first request after signing in brings the cart of the guest along. */
  private async visitor(req: AppRequest, res: Response): Promise<Visitor> {
    const token = readExtraCookie(req, 'cart'), customerId = req.customer?.id ?? null
    if (customerId && token !== undefined && (await this.cart.takeOver(customerId, token))) clearExtraCookie(res, 'cart')
    return { customerId, token }
  }
}
