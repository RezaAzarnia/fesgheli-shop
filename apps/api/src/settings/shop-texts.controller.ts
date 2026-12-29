import { Body, Controller, Get, Header, Put, UseInterceptors } from '@nestjs/common'
import { ApiCookieAuth, ApiDefaultResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Info, MeStaff, Public, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { OneLine } from '../rate-limit/one-line.js'
import { AdminShopTextsDto, ShopTextsDto, ShopTextsUpdateDto } from './shop-texts.dto.js'
import { ShopTexts } from './shop-texts.service.js'

/** What the shop says about itself. Rules, states and errors: docs/modules/shop-texts.md. */
@ApiTags('shop')
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ version: '1' })
@UseInterceptors(OneLine)
export class ShopTextsController {
  constructor(private readonly texts: ShopTexts) {}

  @Get('shop-texts') @Public() @Header('Cache-Control', 'public, max-age=60') @ApiOkResponse({ type: ShopTextsDto })
  shown(): Promise<ShopTextsDto> { return this.texts.forShop() }
}

@ApiTags('settings')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin', version: '1' })
export class SettingsController {
  constructor(private readonly texts: ShopTexts) {}

  @Get('shop-texts') @Staff('settings.write', { plainRead: true }) @ApiOkResponse({ type: AdminShopTextsDto })
  shopTexts(): Promise<AdminShopTextsDto> { return this.texts.forPanel() }
  @Put('shop-texts') @Staff('settings.write') @ApiOkResponse({ type: AdminShopTextsDto })
  saveShopTexts(@MeStaff() me: StaffActor, @Body() b: ShopTextsUpdateDto, @Info() info: RequestInfo): Promise<AdminShopTextsDto> { return this.texts.save(me, b, info) }
}
