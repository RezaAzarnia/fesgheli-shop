import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common'
import { ApiCookieAuth, ApiCreatedResponse, ApiDefaultResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Info, MeStaff, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { SMALL } from '../catalog/catalog.controller.js'
import { ProblemDto } from '../common/problem.dto.js'
import { CollectionCreateDto, CollectionDto, CollectionProductsDto, CollectionStatusDto, CollectionUpdateDto, RulesDto } from './collections.dto.js'
import { CollectionsService } from './collections.service.js'
import { CostsDto, PageQueryDto, PriceChangeDto, PricesDto, ProductCreateDto, ProductDto, ProductMediaUpdateDto, ProductPageDto, ProductQueryDto, ProductStatusDto, ProductUpdateDto, SizeSystemChangeDto, VariantDto, VariantsCreateDto, VariantUpdateDto } from './products.dto.js'
import { ProductsService } from './products.service.js'
import { VariantsService } from './variants.service.js'

/** Rules, states and errors: docs/modules/products.md. */
@ApiTags('products')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin', version: '1' })
export class ProductsController {
  constructor(private readonly products: ProductsService, private readonly variants: VariantsService) {}

  @Get('products') @Staff('catalog.read') @ApiOkResponse({ type: ProductPageDto })
  list(@MeStaff() me: StaffActor, @Query() q: ProductQueryDto): Promise<ProductPageDto> { return this.products.list(me, q) }
  @Post('products') @Staff('catalog.write') @ApiCreatedResponse({ type: ProductDto })
  create(@MeStaff() me: StaffActor, @Body() b: ProductCreateDto, @Info() info: RequestInfo): Promise<ProductDto> { return this.products.create(me, b, info) }
  @Get('products/:id') @Staff('catalog.read') @ApiOkResponse({ type: ProductDto })
  get(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string): Promise<ProductDto> { return this.products.get(me, id) }
  @Put('products/:id') @Staff('catalog.write') @ApiOkResponse({ type: ProductDto })
  update(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: ProductUpdateDto, @Info() info: RequestInfo): Promise<ProductDto> { return this.products.update(me, id, b, info) }
  /** For a product that was never published: the same goods, with the sizes that are really on the label. */
  @Put('products/:id/size-system') @Staff('catalog.write') @ApiOkResponse({ type: ProductDto })
  sizeSystem(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: SizeSystemChangeDto, @Info() info: RequestInfo): Promise<ProductDto> { return this.products.changeSizeSystem(me, id, b, info) }
  @Put('products/:id/media') @Staff('catalog.write') @ApiOkResponse({ type: ProductDto })
  pictures(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: ProductMediaUpdateDto, @Info() info: RequestInfo): Promise<ProductDto> { return this.products.setMedia(me, id, b, info) }
  @Put('products/:id/status') @Staff('catalog.publish') @ApiOkResponse({ type: ProductDto })
  status(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: ProductStatusDto, @Info() info: RequestInfo): Promise<ProductDto> { return this.products.setStatus(me, id, b, info) }

  /** Also needs prices.write, because a variant cannot exist without a price. */
  @Post('products/:id/variants') @Staff('catalog.write', { also: 'prices.write' }) @ApiCreatedResponse({ type: VariantDto, isArray: true })
  createVariants(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: VariantsCreateDto, @Info() info: RequestInfo): Promise<VariantDto[]> { return this.variants.create(me, id, b, info) }
  @Put('variants/prices') @Staff('prices.write') @ApiOkResponse({ type: VariantDto, isArray: true })
  prices(@MeStaff() me: StaffActor, @Body() b: PricesDto, @Info() info: RequestInfo): Promise<VariantDto[]> { return this.variants.setPrices(me, b, info) }
  @Put('variants/costs') @Staff('costs.write') @ApiOkResponse({ type: VariantDto, isArray: true })
  costs(@MeStaff() me: StaffActor, @Body() b: CostsDto, @Info() info: RequestInfo): Promise<VariantDto[]> { return this.variants.setCosts(me, b, info) }
  @Put('variants/:id') @Staff('catalog.write') @ApiOkResponse({ type: VariantDto })
  updateVariant(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: VariantUpdateDto, @Info() info: RequestInfo): Promise<VariantDto> { return this.variants.update(me, id, b, info) }
  @Get('variants/:id/price-history') @Staff('catalog.read') @ApiOkResponse({ type: PriceChangeDto, isArray: true })
  history(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string): Promise<PriceChangeDto[]> { return this.variants.history(me, id) }
}

@ApiTags('collections')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin/collections', version: '1' })
export class CollectionsController {
  constructor(private readonly collections: CollectionsService) {}

  @Get() @Staff('catalog.read') @ApiOkResponse({ type: CollectionDto, isArray: true })
  list(): Promise<CollectionDto[]> { return this.collections.list() }
  @Post() @Staff('catalog.write') @ApiCreatedResponse({ type: CollectionDto })
  create(@MeStaff() me: StaffActor, @Body() b: CollectionCreateDto, @Info() info: RequestInfo): Promise<CollectionDto> { return this.collections.create(me, b, info) }
  /** Reads only: what an automatic collection with these rules would hold. */
  @Post('preview') @HttpCode(200) @Staff('catalog.read') @ApiOkResponse({ type: ProductPageDto })
  preview(@Body() b: RulesDto, @Query() page: PageQueryDto): Promise<ProductPageDto> { return this.collections.preview(b, page) }
  @Put(':id') @Staff('catalog.write') @ApiOkResponse({ type: CollectionDto })
  update(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: CollectionUpdateDto, @Info() info: RequestInfo): Promise<CollectionDto> { return this.collections.update(me, id, b, info) }
  @Put(':id/status') @Staff('catalog.publish') @ApiOkResponse({ type: CollectionDto })
  status(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: CollectionStatusDto, @Info() info: RequestInfo): Promise<CollectionDto> { return this.collections.setStatus(me, id, b, info) }
  @Get(':id/products') @Staff('catalog.read') @ApiOkResponse({ type: ProductPageDto })
  members(@Param('id', ParseUUIDPipe, SMALL) id: string, @Query() page: PageQueryDto): Promise<ProductPageDto> { return this.collections.members(id, page) }
  @Put(':id/products') @Staff('catalog.write') @ApiOkResponse({ type: CollectionDto })
  setProducts(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: CollectionProductsDto, @Info() info: RequestInfo): Promise<CollectionDto> { return this.collections.setProducts(me, id, b, info) }
}
