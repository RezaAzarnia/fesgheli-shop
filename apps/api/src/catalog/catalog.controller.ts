import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common'
import { ApiCookieAuth, ApiCreatedResponse, ApiDefaultResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger'
import { Info, MeStaff, type RequestInfo, Staff, type StaffActor } from '../access/access.js'
import { ProblemDto } from '../common/problem.dto.js'
import { CatalogService } from './catalog.service.js'
import {
  AttributeCreateDto, AttributeDto, AttributeOrderDto, AttributeUpdateDto, BrandCreateDto, BrandDto, BrandUpdateDto, CategoryCreateDto, CategoryDto, CategoryOrderDto, CategoryUpdateDto,
  ColorCreateDto, ColorDto, ColorUpdateDto, OrderDto, SizeCreateDto, SizeDto, SizeGuideCreateDto, SizeGuideDto, SizeGuideUpdateDto, SizeSystemCreateDto, SizeSystemDto, SizeSystemUpdateDto, SizeSystemWithSizesDto, SizeUpdateDto,
} from './catalog.dto.js'

/** The database writes ids in small letters; comparisons and the audit trail need the same spelling. */
export const SMALL = { transform: (id: string) => id.toLowerCase() }

/** Base lists for the panel. Rules, states and errors: docs/modules/catalog-basics.md. "order" stands before ":id" on purpose. */
@ApiTags('catalogue lists')
@ApiCookieAuth()
@ApiDefaultResponse({ type: ProblemDto })
@Controller({ path: 'admin', version: '1' })
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('brands') @Staff('catalog.read') @ApiOkResponse({ type: BrandDto, isArray: true })
  brands(): Promise<BrandDto[]> { return this.catalog.brands() }
  @Post('brands') @Staff('catalog.write') @ApiCreatedResponse({ type: BrandDto })
  createBrand(@MeStaff() me: StaffActor, @Body() b: BrandCreateDto, @Info() info: RequestInfo): Promise<BrandDto> { return this.catalog.createBrand(me, b, info) }
  @Put('brands/:id') @Staff('catalog.write') @ApiOkResponse({ type: BrandDto })
  updateBrand(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: BrandUpdateDto, @Info() info: RequestInfo): Promise<BrandDto> { return this.catalog.updateBrand(me, id, b, info) }

  @Get('colors') @Staff('catalog.read') @ApiOkResponse({ type: ColorDto, isArray: true })
  colors(): Promise<ColorDto[]> { return this.catalog.colors() }
  @Post('colors') @Staff('catalog.write') @ApiCreatedResponse({ type: ColorDto })
  createColor(@MeStaff() me: StaffActor, @Body() b: ColorCreateDto, @Info() info: RequestInfo): Promise<ColorDto> { return this.catalog.createColor(me, b, info) }
  @Put('colors/order') @HttpCode(204) @Staff('catalog.write') @ApiNoContentResponse()
  orderColors(@MeStaff() me: StaffActor, @Body() b: OrderDto, @Info() info: RequestInfo): Promise<void> { return this.catalog.orderColors(me, b.ids, info) }
  @Put('colors/:id') @Staff('catalog.write') @ApiOkResponse({ type: ColorDto })
  updateColor(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: ColorUpdateDto, @Info() info: RequestInfo): Promise<ColorDto> { return this.catalog.updateColor(me, id, b, info) }

  @Get('size-guides') @Staff('catalog.read') @ApiOkResponse({ type: SizeGuideDto, isArray: true })
  sizeGuides(): Promise<SizeGuideDto[]> { return this.catalog.sizeGuides() }
  @Post('size-guides') @Staff('catalog.write') @ApiCreatedResponse({ type: SizeGuideDto })
  createSizeGuide(@MeStaff() me: StaffActor, @Body() b: SizeGuideCreateDto, @Info() info: RequestInfo): Promise<SizeGuideDto> { return this.catalog.createSizeGuide(me, b, info) }
  @Put('size-guides/:id') @Staff('catalog.write') @ApiOkResponse({ type: SizeGuideDto })
  updateSizeGuide(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: SizeGuideUpdateDto, @Info() info: RequestInfo): Promise<SizeGuideDto> { return this.catalog.updateSizeGuide(me, id, b, info) }

  @Get('size-systems') @Staff('catalog.read') @ApiOkResponse({ type: SizeSystemWithSizesDto, isArray: true })
  sizeSystems(): Promise<SizeSystemWithSizesDto[]> { return this.catalog.sizeSystems() }
  @Post('size-systems') @Staff('catalog.write') @ApiCreatedResponse({ type: SizeSystemDto })
  createSizeSystem(@MeStaff() me: StaffActor, @Body() b: SizeSystemCreateDto, @Info() info: RequestInfo): Promise<SizeSystemDto> { return this.catalog.createSizeSystem(me, b, info) }
  @Put('size-systems/order') @HttpCode(204) @Staff('catalog.write') @ApiNoContentResponse()
  orderSizeSystems(@MeStaff() me: StaffActor, @Body() b: OrderDto, @Info() info: RequestInfo): Promise<void> { return this.catalog.orderSizeSystems(me, b.ids, info) }
  @Put('size-systems/:id') @Staff('catalog.write') @ApiOkResponse({ type: SizeSystemDto })
  updateSizeSystem(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: SizeSystemUpdateDto, @Info() info: RequestInfo): Promise<SizeSystemDto> { return this.catalog.updateSizeSystem(me, id, b, info) }
  @Post('size-systems/:id/sizes') @Staff('catalog.write') @ApiCreatedResponse({ type: SizeDto })
  createSize(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: SizeCreateDto, @Info() info: RequestInfo): Promise<SizeDto> { return this.catalog.createSize(me, id, b, info) }
  @Put('size-systems/:id/sizes/order') @HttpCode(204) @Staff('catalog.write') @ApiNoContentResponse()
  orderSizes(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: OrderDto, @Info() info: RequestInfo): Promise<void> { return this.catalog.orderSizes(me, id, b.ids, info) }
  @Put('sizes/:id') @Staff('catalog.write') @ApiOkResponse({ type: SizeDto })
  updateSize(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: SizeUpdateDto, @Info() info: RequestInfo): Promise<SizeDto> { return this.catalog.updateSize(me, id, b, info) }

  @Get('attributes') @Staff('catalog.read') @ApiOkResponse({ type: AttributeDto, isArray: true })
  attributes(): Promise<AttributeDto[]> { return this.catalog.attributes() }
  @Post('attributes') @Staff('catalog.write') @ApiCreatedResponse({ type: AttributeDto })
  createAttribute(@MeStaff() me: StaffActor, @Body() b: AttributeCreateDto, @Info() info: RequestInfo): Promise<AttributeDto> { return this.catalog.createAttribute(me, b, info) }
  @Put('attributes/order') @HttpCode(204) @Staff('catalog.write') @ApiNoContentResponse()
  orderAttributes(@MeStaff() me: StaffActor, @Body() b: AttributeOrderDto, @Info() info: RequestInfo): Promise<void> { return this.catalog.orderAttributes(me, b, info) }
  @Put('attributes/:id') @Staff('catalog.write') @ApiOkResponse({ type: AttributeDto })
  updateAttribute(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: AttributeUpdateDto, @Info() info: RequestInfo): Promise<AttributeDto> { return this.catalog.updateAttribute(me, id, b, info) }

  @Get('categories') @Staff('catalog.read') @ApiOkResponse({ type: CategoryDto, isArray: true })
  categories(): Promise<CategoryDto[]> { return this.catalog.categories() }
  @Post('categories') @Staff('catalog.write') @ApiCreatedResponse({ type: CategoryDto })
  createCategory(@MeStaff() me: StaffActor, @Body() b: CategoryCreateDto, @Info() info: RequestInfo): Promise<CategoryDto> { return this.catalog.createCategory(me, b, info) }
  @Put('categories/order') @HttpCode(204) @Staff('catalog.write') @ApiNoContentResponse()
  orderCategories(@MeStaff() me: StaffActor, @Body() b: CategoryOrderDto, @Info() info: RequestInfo): Promise<void> { return this.catalog.orderCategories(me, b, info) }
  @Put('categories/:id') @Staff('catalog.write') @ApiOkResponse({ type: CategoryDto })
  updateCategory(@MeStaff() me: StaffActor, @Param('id', ParseUUIDPipe, SMALL) id: string, @Body() b: CategoryUpdateDto, @Info() info: RequestInfo): Promise<CategoryDto> { return this.catalog.updateCategory(me, id, b, info) }
}
