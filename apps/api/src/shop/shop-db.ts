import { Inject, Injectable } from '@nestjs/common'
import { ENV, type Env } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'

/**
 * The same database and role, but a few connections of its own for what strangers may ask. However many of them come, and also while Redis is
 * down and nobody is counted, signing in, staff and later the checkout keep theirs. Who finds none free within 3 s gets 503.
 */
@Injectable()
export class ShopDb extends PrismaService {
  static override readonly title = 'shop'
  constructor(@Inject(ENV) env: Env) { super({ ...env, DB_POOL_MAX: env.SHOP_DB_POOL_MAX }) }
}
