import { Inject, Injectable, Logger, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'
import { ENV, type Env } from '../config/env.js'
import { type Prisma, PrismaClient } from '../generated/prisma/client.js'

/** PostgreSQL ended the transaction so that another one could go on: 40P01 and 40001. Prisma has a code of its own for them. */
export const isCollision = (e: unknown) => { const x = e as { code?: string; meta?: unknown }; return x?.code === 'P2034' || (x?.code === 'P2010' && /\b(40P01|40001)\b/.test(JSON.stringify(x.meta ?? ''))) }

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnApplicationShutdown {
  /** Which pool a connection belongs to, in the list of PostgreSQL. */
  static readonly title: string = 'api'
  private readonly log = new Logger('Database')
  private roleChecked = false

  constructor(@Inject(ENV) env: Env) {
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL, max: env.DB_POOL_MAX, application_name: `fesgheli-${(new.target as typeof PrismaService).title}-${env.NODE_ENV}`,
        connectionTimeoutMillis: 3_000, idleTimeoutMillis: 30_000, statement_timeout: 10_000, idle_in_transaction_session_timeout: 15_000,
        options: '-c jit=off', // compiling a question takes seconds and pays only for reports that run for minutes; ours are short, and it would be done again each time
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

  /** For work that changes only this database: after a collision it is done again, three times in all, together within the timeout: a request must end before 15 s. */
  async change<T>(work: (tx: Prisma.TransactionClient) => Promise<T>, timeout = 5_000): Promise<T> {
    for (let n = 1, end = performance.now() + timeout; ; n++) try { return await this.$transaction(work, { timeout: Math.max(1_000, Math.ceil(end - performance.now())) }) } catch (e) { if (n === 3 || !isCollision(e) || performance.now() > end) throw e }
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
