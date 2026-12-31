import { type DynamicModule, Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, DiscoveryModule } from '@nestjs/core'
import { LoggerModule } from 'nestjs-pino'
import type { DestinationStream } from 'pino'
import { AccessGuard } from './access.guard.js'
import { RouteRules } from './access/access.js'
import { AuditService } from './audit/audit.service.js'
import { BusinessController } from './business/business.controller.js'
import { CouponsService } from './business/coupons.service.js'
import { AdminCustomersService } from './business/customers.service.js'
import { ExpensesService } from './business/expenses.service.js'
import { InStoreSalesService } from './business/in-store.service.js'
import { OrderSmsService } from './business/order-sms.service.js'
import { Phase5Controller } from './business/phase5.controller.js'
import { PurchasesService } from './business/purchases.service.js'
import { ReportsService } from './business/reports.service.js'
import { ReturnsService } from './business/returns.service.js'
import { AuthController, MeController } from './auth/auth.controller.js'
import { CustomerAuth } from './auth/customer-auth.js'
import { CustomerSessions } from './auth/customer-sessions.js'
import { OtpService } from './auth/otp.service.js'
import { BaseLists } from './catalog/base-lists.js'
import { CatalogController } from './catalog/catalog.controller.js'
import { CatalogService } from './catalog/catalog.service.js'
import { loggerOptions } from './common/logger.js'
import { ProblemFilter } from './common/problem.js'
import { TimeoutInterceptor } from './common/timeout.interceptor.js'
import { ENV, type Env } from './config/env.js'
import { InventoryController } from './inventory/inventory.controller.js'
import { InventoryService } from './inventory/inventory.service.js'
import { JobQueue } from './jobs/job-queue.js'
import { ExcelController } from './excel/excel.controller.js'
import { ExcelService } from './excel/excel.service.js'
import { HealthController } from './health/health.controller.js'
import { PrismaService } from './infra/prisma.service.js'
import { RedisService } from './infra/redis.service.js'
import { MediaController, MediaFilesController } from './media/media.controller.js'
import { MediaService } from './media/media.service.js'
import { FolderStorage, MEDIA_STORAGE } from './media/storage.js'
import { MetaController } from './meta/meta.controller.js'
import { CollectionsService } from './products/collections.service.js'
import { CollectionsController, ProductsController } from './products/products.controller.js'
import { ProductsService } from './products/products.service.js'
import { VariantsService } from './products/variants.service.js'
import { CartController } from './orders/cart.controller.js'
import { CartService } from './orders/cart.service.js'
import { AddressesController, ShippingController } from './orders/delivery.controller.js'
import { DeliveryService } from './orders/delivery.service.js'
import { createGateway, GATEWAY } from './orders/gateway.js'
import { AdminOrdersController, CheckoutController, TestGatewayController } from './orders/orders.controller.js'
import { OrdersService } from './orders/orders.service.js'
import { PaymentsService } from './orders/payments.service.js'
import { RateLimitGuard } from './rate-limit/rate-limit.guard.js'
import { RateLimiter } from './rate-limit/rate-limiter.js'
import { DashboardController, DashboardService } from './dashboard/dashboard.controller.js'
import { SettingsController, ShopTextsController } from './settings/shop-texts.controller.js'
import { ShopTexts } from './settings/shop-texts.service.js'
import { ShopController } from './shop/shop.controller.js'
import { ShopDb } from './shop/shop-db.js'
import { ShopService } from './shop/shop.service.js'
import { CatalogueSnapshot } from './shop/snapshot.js'
import { createSmsProvider } from './sms/providers.js'
import { SMS_PROVIDER, SmsService } from './sms/sms.js'
import { LoginThrottle } from './staff/login-throttle.js'
import { SecondFactor } from './staff/second-factor.js'
import { StaffAdmin } from './staff/staff-admin.js'
import { StaffAuth } from './staff/staff-auth.js'
import { StaffAuthController, StaffController } from './staff/staff.controller.js'
import { StaffSessions } from './staff/staff-sessions.js'

export interface AppOptions { logStream?: DestinationStream; imports?: DynamicModule['imports'] }

@Module({})
export class AppModule {
  static forRoot(env: Env, options: AppOptions = {}): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [LoggerModule.forRoot(loggerOptions(env, options.logStream)), DiscoveryModule, ...(options.imports ?? [])],
      controllers: [HealthController, ShopTextsController, SettingsController, DashboardController, MetaController, AuthController, MeController, StaffAuthController, StaffController, CatalogController, ProductsController, CollectionsController, MediaController, MediaFilesController, InventoryController, BusinessController, Phase5Controller, ExcelController, ShopController, CartController, AddressesController, ShippingController, CheckoutController, TestGatewayController, AdminOrdersController],
      providers: [
        { provide: ENV, useValue: env },
        PrismaService, ShopDb, CatalogueSnapshot,
        RedisService,
        RateLimiter,
        JobQueue,
        AuditService, CustomerAuth, CustomerSessions, OtpService, SmsService, LoginThrottle, SecondFactor, StaffAdmin, StaffAuth, StaffSessions, RouteRules, BaseLists, CatalogService, ShopTexts, DashboardService, ProductsService, VariantsService, CollectionsService, MediaService, InventoryService, PurchasesService, ExpensesService, CouponsService, InStoreSalesService, ReturnsService, ReportsService, OrderSmsService, AdminCustomersService, ExcelService, ShopService, CartService, DeliveryService, OrdersService, PaymentsService,
        { provide: GATEWAY, inject: [PrismaService], useFactory: (db: PrismaService) => createGateway(env, db) },
        { provide: MEDIA_STORAGE, useFactory: () => (env.MEDIA_ROOT ? new FolderStorage(env.MEDIA_ROOT) : null) },
        { provide: SMS_PROVIDER, useFactory: () => createSmsProvider(env) },
        { provide: APP_FILTER, useClass: ProblemFilter },
        { provide: APP_GUARD, useClass: RateLimitGuard }, // before the access guard: floods must not reach the database
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_INTERCEPTOR, useClass: TimeoutInterceptor },
      ],
      exports: [ENV, PrismaService, RedisService, RateLimiter, JobQueue],
    }
  }
}
