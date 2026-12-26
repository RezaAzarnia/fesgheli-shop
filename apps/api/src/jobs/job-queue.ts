import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common'
import { fromPrisma, PgBoss } from 'pg-boss'
import type { Prisma } from '../generated/prisma/client.js'
import { ENV, type Env } from '../config/env.js'
import { type Envelope, type JobDefinition, jobIdFor, JOBS_SCHEMA } from './job.js'

export interface EnqueueOptions {
  requestId: string
  /** Names the business event, such as "order-paid:<id>". A second job with the same key is not created. */
  dedupeKey?: string
  startAfter?: Date
}

/** Creates jobs. Running them is the worker's task, in another process. */
@Injectable()
export class JobQueue implements OnApplicationShutdown {
  private readonly log = new Logger('Jobs')
  private readonly boss: PgBoss
  private ready: Promise<unknown> | undefined

  constructor(@Inject(ENV) env: Env) {
    // Its own small pool, for queue settings only. Borrowing from the main pool could deadlock: callers already hold a transaction.
    this.boss = new PgBoss({ connectionString: env.DATABASE_URL, max: 2, connectionTimeoutMillis: 3_000, application_name: `fesgheli-api-jobs-${env.NODE_ENV}`, schema: JOBS_SCHEMA, createSchema: false, migrate: false, supervise: false, schedule: false, registerInstance: false, openTelemetry: { enabled: false } })
    this.boss.on('error', (err) => this.log.error({ err }, 'job queue error'))
  }

  /**
   * Must be given the transaction that makes the change: the job then exists exactly if the change does.
   * That is the transactional outbox, without a second table. Returns null if the event already has its job.
   */
  async enqueue<T extends object>(tx: Prisma.TransactionClient, job: JobDefinition<T>, data: T, o: EnqueueOptions): Promise<string | null> {
    const envelope: Envelope = { requestId: o.requestId, data: job.payload.parse(data) }
    await this.start()
    return this.boss.send(job.name, envelope, {
      db: fromPrisma(tx), ...(o.dedupeKey ? { id: jobIdFor(job.name, o.dedupeKey) } : {}), ...(o.startAfter ? { startAfter: o.startAfter } : {}),
    })
  }

  /** Works for a job that has not finished. A running handler sees its AbortSignal. */
  async cancel(tx: Prisma.TransactionClient, job: JobDefinition, id: string): Promise<void> {
    await this.start()
    await this.boss.cancel(job.name, id, { db: fromPrisma(tx) })
  }

  /** Started by the first use, so an unreachable database does not keep the API from starting. */
  private start() {
    this.ready ??= this.boss.start().catch((err) => { this.ready = undefined; throw err })
    return this.ready
  }

  async onApplicationShutdown() {
    if (this.ready) await this.boss.stop({ graceful: false }).catch(() => undefined)
  }
}
