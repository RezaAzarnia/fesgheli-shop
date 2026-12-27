import { Controller, Get, Header, Param, Query } from '@nestjs/common'
import { ApiDefaultResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Public } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { CardDto, RedirectDto, RedirectQueryDto, ShopCollectionDto, ShopPageDto, ShopProductDto, ShopQueryDto, ShopTopCategoryDto } from './shop.dto.js'
import { ShopService } from './shop.service.js'

/** The same for everybody, so a browser may keep it for a minute. Express adds an ETag; a refusal is never kept. */
const Brief = () => Header('Cache-Control', 'public, max-age=60')

/** What anybody may see. Rules, states and errors: docs/modules/shop-catalogue.md. */
@ApiTags('shop')
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ version: '1' })
export class ShopController {
  constructor(private readonly shop: ShopService) {}

  @Get('products') @Public() @Brief() @ApiOkResponse({ type: ShopPageDto })
  list(@Query() q: ShopQueryDto): Promise<ShopPageDto> { return this.shop.list(q) }
  @Get('products/:slug') @Public() @Brief() @ApiOkResponse({ type: ShopProductDto })
  product(@Param('slug') slug: string): Promise<ShopProductDto> { return this.shop.product(slug) }
  @Get('products/:slug/related') @Public() @Brief() @ApiOkResponse({ type: CardDto, isArray: true })
  related(@Param('slug') slug: string): Promise<CardDto[]> { return this.shop.related(slug) }
  @Get('categories') @Public() @Brief() @ApiOkResponse({ type: ShopTopCategoryDto, isArray: true })
  categories(): Promise<ShopTopCategoryDto[]> { return this.shop.categories() }
  /** Their goods: GET /products?collection=… */
  @Get('collections') @Public() @Brief() @ApiOkResponse({ type: ShopCollectionDto, isArray: true })
  collections(): Promise<ShopCollectionDto[]> { return this.shop.collections() }
  @Get('collections/:slug') @Public() @Brief() @ApiOkResponse({ type: ShopCollectionDto })
  collection(@Param('slug') slug: string): Promise<ShopCollectionDto> { return this.shop.collection(slug) }
  /** For a page that no longer exists under its address. */
  @Get('redirects') @Public() @Brief() @ApiOkResponse({ type: RedirectDto })
  redirect(@Query() { path }: RedirectQueryDto): Promise<RedirectDto> { return this.shop.redirect(path) }
}
