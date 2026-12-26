import { Inject, Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common'
import { Redis } from 'ioredis'
import { ENV, type Env } from '../config/env.js'

/**
 * Plain Redis protocol through ioredis. Nothing here may depend on one server product:
 * development uses Garnet, CI and production use Redis. test/redis lists the behaviour we rely on.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnApplicationShutdown {
  readonly client: Redis
  private readonly log = new Logger('Redis')

  constructor(@Inject(ENV) env: Env) {
    this.client = new Redis(env.REDIS_URL, {
      keyPrefix: env.REDIS_KEY_PREFIX, lazyConnect: true, connectTimeout: 3_000, commandTimeout: 2_000,
      maxRetriesPerRequest: 1, enableOfflineQueue: false, // fail fast: callers decide what an outage means
      retryStrategy: (n) => Math.min(n * 200, 3_000),
    })
    let down = false
    this.client.on('error', (err) => { if (!down) this.log.error({ err }, 'redis is not reachable'); down = true })
    this.client.on('ready', () => { if (down) this.log.log('redis is back'); down = false })
  }

  async onModuleInit() {
    await this.client.connect().catch(() => undefined) // logged above; ioredis keeps retrying
  }

  async check(): Promise<void> {
    await this.client.ping()
  }

  onApplicationShutdown() {
    this.client.disconnect()
  }
}
