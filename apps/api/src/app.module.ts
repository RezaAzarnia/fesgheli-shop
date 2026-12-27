import { type DynamicModule, Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core'
import { LoggerModule } from 'nestjs-pino'
import type { DestinationStream } from 'pino'
import { loggerOptions } from './common/logger.js'
import { ProblemFilter } from './common/problem.js'
import { TimeoutInterceptor } from './common/timeout.interceptor.js'
import { ENV, type Env } from './config/env.js'
import { JobQueue } from './jobs/job-queue.js'
import { HealthController } from './health/health.controller.js'
import { PrismaService } from './infra/prisma.service.js'
import { RedisService } from './infra/redis.service.js'
import { MetaController } from './meta/meta.controller.js'
import { RateLimitGuard } from './rate-limit/rate-limit.guard.js'
import { RateLimiter } from './rate-limit/rate-limiter.js'

export interface AppOptions { logStream?: DestinationStream; imports?: DynamicModule['imports'] }

@Module({})
export class AppModule {
  static forRoot(env: Env, options: AppOptions = {}): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [LoggerModule.forRoot(loggerOptions(env, options.logStream)), ...(options.imports ?? [])],
      controllers: [HealthController, MetaController],
      providers: [
        { provide: ENV, useValue: env },
        PrismaService,
        RedisService,
        RateLimiter,
        JobQueue,
        { provide: APP_FILTER, useClass: ProblemFilter },
        { provide: APP_GUARD, useClass: RateLimitGuard },
        { provide: APP_INTERCEPTOR, useClass: TimeoutInterceptor },
      ],
      exports: [ENV, PrismaService, RedisService, RateLimiter, JobQueue],
    }
  }
}
