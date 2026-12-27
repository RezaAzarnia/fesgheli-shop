import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common'
import { fromPrisma, PgBoss } from 'pg-boss'
import type { Prisma } from '../generated/prisma/client.js'
import { ENV, type Env } from '../config/env.js'
import { DEAD_LETTER, type Envelope, type JobDefinition, jobIdFor, JOBS_SCHEMA } from './job.js'

export interface EnqueueOptions {
  requestId: string
  /** Names the business event, such as "order-paid:<id>". While its job is waiting, running or done, no second one is created. */
  dedupeKey?: string
  startAfter?: Date
}

/**
 * created: a new job. again: the earlier one had failed for good and was replaced.
 * exists: the event has its job already, waiting, running or done.
 * held: its job failed or was cancelled and a person must decide first. The caller must not act as if the work will happen.
 */
export interface Enqueued { id: string; outcome: 'created' | 'again' | 'exists' | 'held' }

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
   * That is the transactional outbox, without a second table.
   */
  async enqueue<T extends object>(tx: Prisma.TransactionClient, job: JobDefinition<T>, data: T, o: EnqueueOptions): Promise<Enqueued> {
    const envelope: Envelope = { requestId: o.requestId, data: job.payload.parse(data) }
    await this.start()
    const db = fromPrisma(tx), id = o.dedupeKey ? jobIdFor(job.name, o.dedupeKey) : undefined
    const send = () => this.boss.send(job.name, envelope, { db, ...(id ? { id } : {}), ...(o.startAfter ? { startAfter: o.startAfter } : {}) })
    const created = await send()
    if (created) return { id: created, outcome: 'created' }
    if (!id) throw new Error(`the job ${job.name} was not created`)
    // The lock makes parallel requests for the same event wait here; the second one then sees what the first one did.
    for (let i = 0; i < 3; i++) {
      const [old] = await tx.$queryRaw<{ state: string }[]>`SELECT state::text FROM pgboss.job WHERE name = ${job.name} AND id = ${id}::uuid FOR UPDATE`
      if (old && old.state !== 'failed' && old.state !== 'cancelled') return { id, outcome: 'exists' }
      if (old && job.afterFailure === 'person') {
        this.log.error({ job: job.name, jobId: id, requestId: o.requestId, state: old.state }, 'not started again: a person must decide')
        return { id, outcome: 'held' }
      }
      if (old) await tx.$executeRaw`DELETE FROM pgboss.job WHERE (name = ${job.name} AND id = ${id}::uuid) OR (name = ${DEAD_LETTER} AND source_name = ${job.name} AND source_id = ${id}::uuid)`
      if (await send()) return { id, outcome: old ? 'again' : 'created' }
    }
    throw new Error(`the job ${job.name} could not be created`)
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
