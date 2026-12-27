import { Logger } from '@nestjs/common'
import { type Job, PgBoss } from 'pg-boss'
import { redactText } from '../common/redact.js'
import type { Env } from '../config/env.js'
import { DEAD_LETTER, type Envelope, type JobDefinition, JOBS_SCHEMA, NOT_CLOSED } from './job.js'

export interface JobContext { jobId: string; requestId: string; attempt: number; signal: AbortSignal }
export interface JobHandler<T extends object = object> { job: JobDefinition<T>; run(data: T, ctx: JobContext): Promise<void> }
export const handler = <T extends object>(job: JobDefinition<T>, run: JobHandler<T>['run']): JobHandler => ({ job, run }) as unknown as JobHandler

export interface WorkerOptions { pollSeconds?: number; superviseSeconds?: number; lateSeconds?: number; concurrency?: number }

export class JobWorker {
  private readonly log = new Logger('Worker')
  private readonly boss: PgBoss
  private watch: NodeJS.Timeout | undefined

  constructor(env: Env, private readonly handlers: JobHandler[], private readonly options: WorkerOptions = {}) {
    const every = options.superviseSeconds ?? 30
    this.boss = new PgBoss({
      connectionString: env.DATABASE_URL, max: 4, application_name: `fesgheli-worker-${env.NODE_ENV}`, connectionTimeoutMillis: 3_000,
      schema: JOBS_SCHEMA, createSchema: false, migrate: false, openTelemetry: { enabled: false },
      superviseIntervalSeconds: every, monitorIntervalSeconds: every, reindex: false, // reindexing needs the owner of the tables
    })
    let last = 0
    this.boss.on('error', (err) => { if (Date.now() - last > 10_000) { last = Date.now(); this.log.error({ err }, 'job queue error') } })
    this.boss.on('warning', (w) => this.log.warn({ warning: w.message }, 'job queue warning'))
  }

  async start(): Promise<void> {
    await this.boss.start()
    // Everything that can be refused comes first, so no job is taken by a worker that then fails to start.
    const have = new Set((await this.boss.getQueues()).map((q) => q.name))
    const missing = this.handlers.filter((h) => !have.has(h.job.name)).map((h) => h.job.name)
    if (missing.length) throw new Error(`queues are missing, run the migration first: ${missing.join(', ')}`)
    for (const h of this.handlers) if (h.job.schedule) await this.boss.schedule(h.job.name, h.job.schedule.cron, { requestId: 'schedule', data: h.job.schedule.payload } satisfies Envelope, { tz: h.job.schedule.timeZone })
    for (const h of this.handlers) {
      await this.boss.work(h.job.name, { pollingIntervalSeconds: this.options.pollSeconds ?? 2, localConcurrency: this.options.concurrency ?? 2 }, ([job]) => this.run(h, job as Job<Envelope>))
    }
    const known = new Set(this.handlers.filter((h) => h.job.schedule).map((h) => h.job.name))
    for (const s of await this.boss.getSchedules()) if (!known.has(s.name)) await this.boss.unschedule(s.name, s.key)
    this.watch = setInterval(() => void this.report(), 60_000).unref()
    this.log.log({ jobs: this.handlers.map((h) => h.job.name) }, 'worker started')
  }

  private async run(h: JobHandler, job: Job<Envelope>): Promise<void> {
    const ctx: JobContext = { jobId: job.id, requestId: String(job.data?.requestId ?? 'unknown'), attempt: (job.retryCount ?? 0) + 1, signal: job.signal }
    const line = { job: h.job.name, jobId: ctx.jobId, requestId: ctx.requestId, attempt: ctx.attempt }
    const t = Date.now()
    try {
      await h.run(h.job.payload.parse(job.data?.data), ctx)
      if (ctx.signal.aborted) throw new Error('stopped: took too long, was cancelled or the worker is shutting down')
      this.log.log({ ...line, ms: Date.now() - t }, 'job done')
    } catch (err) {
      this.log.error({ ...line, ms: Date.now() - t, err }, 'job failed')
      // The error is stored with the job, so it gets the same cleaning as a log line, and no stack.
      const clean = new Error(redactText(err instanceof Error ? err.message : 'failed').slice(0, 500))
      clean.stack = ''
      throw clean
    }
  }

  /** Two things that nobody would notice otherwise. Every worker looks at all queues, also those of another one that is down. */
  async report() {
    try {
      const { rows } = await this.boss.getDb().executeSql(`SELECT name, count(*)::int AS waiting, extract(epoch FROM now() - min(start_after))::int AS seconds FROM ${JOBS_SCHEMA}.job WHERE state < 'active' AND start_after < now() - CASE WHEN name = $1 THEN 0 ELSE $2::int END * interval '1 second' GROUP BY name`, [DEAD_LETTER, this.options.lateSeconds ?? 3_600]) as { rows: { name: string; waiting: number; seconds: number }[] }
      for (const { name, waiting, seconds } of rows) {
        if (name === DEAD_LETTER) this.log.error({ waiting }, 'jobs have failed for good and wait for a person')
        else this.log.error({ job: name, waiting, seconds }, 'jobs are due but nobody runs them')
      }
      const sensitive = this.handlers.filter((h) => h.job.afterFailure === 'person').map((h) => h.job.name)
      const { rows: [c] } = await this.boss.getDb().executeSql(`SELECT count(*)::int AS waiting FROM ${JOBS_SCHEMA}.job j WHERE state = 'cancelled' AND name = ANY($1::text[]) AND ${NOT_CLOSED}`, [sensitive]) as { rows: { waiting: number }[] }
      if (c?.waiting) this.log.error({ waiting: c.waiting }, 'sensitive jobs were cancelled and wait for a person')
    } catch (err) { this.log.error({ err }, 'the queue could not be looked at') }
  }

  /** Takes no new jobs and waits for running ones. What does not finish in time is retried by another worker. */
  async stop(timeoutMs = 20_000): Promise<void> {
    clearInterval(this.watch)
    await this.boss.stop({ graceful: true, timeout: timeoutMs })
  }
}
