import { Inject, Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import { ENV, type Env } from '../config/env.js'
import { PrismaClient } from '../generated/prisma/client.js'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  private readonly log = new Logger('Database')
  private roleChecked = false

  constructor(@Inject(ENV) env: Env) {
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL, max: env.DB_POOL_MAX, application_name: `fesgheli-api-${env.NODE_ENV}`,
        connectionTimeoutMillis: 3_000, idleTimeoutMillis: 30_000, statement_timeout: 10_000, idle_in_transaction_session_timeout: 15_000,
      }),
      errorFormat: 'minimal', // the default format prints query arguments
    })
  }

  /** An unreachable database keeps the API "not ready"; an over-privileged role stops it. */
  async onModuleInit() {
    try {
      await this.check()
    } catch (err) {
      if (err instanceof UnsafeRoleError) throw err
      this.log.error({ err }, 'database is not reachable; the API reports not ready')
    }
  }

  async check(): Promise<void> {
    if (this.roleChecked) return void (await this.$queryRaw`SELECT 1`)
    const [r] = await this.$queryRaw<{ unsafe: boolean }[]>`
      SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolbypassrls OR has_schema_privilege('public', 'CREATE') AS unsafe
      FROM pg_roles WHERE rolname = current_user`
    if (r?.unsafe !== false) throw new UnsafeRoleError()
    this.roleChecked = true
  }

  async onApplicationShutdown() {
    await this.$disconnect()
  }
}

export class UnsafeRoleError extends Error {
  constructor() {
    super('DATABASE_URL uses a role that can change the schema or roles. Use the runtime role.')
  }
}
