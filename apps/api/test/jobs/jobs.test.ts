import { spawn } from 'node:child_process'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { JobQueue } from '../../src/jobs/job-queue.js'
import { handler, type JobHandler, JobWorker, type WorkerOptions } from '../../src/jobs/job-worker.js'
import { JOBS_SCHEMA } from '../../src/jobs/job.js'
import { PrismaService } from '../../src/infra/prisma.service.js'
import { asApp, asMigrator, startApp, testEnv } from '../helpers/app.js'
import { deadFrom, install, labJob, rowsOf, until } from '../helpers/jobs.js'

let app: NestExpressApplication
let db: PrismaService
let queue: JobQueue
const workers: JobWorker[] = []
beforeAll(async () => { ({ app } = await startApp()); db = app.get(PrismaService); queue = app.get(JobQueue) })
// After each test: every worker holds up to four connections, and the server has 60 for everyone.
afterEach(async () => { await Promise.all(workers.splice(0).map((w) => w.stop(2_000).catch(() => undefined))) })
afterAll(() => app.close())
const work = async (h: JobHandler[], o: WorkerOptions = {}) => { const w = new JobWorker(testEnv(), h, { pollSeconds: 0.5, superviseSeconds: 1, ...o }); workers.push(w); await w.start(); return w }
const requestId = 'req_test'

describe('creating a job', () => {
  it('exists only if the transaction commits', async () => {
    const job = labJob(); await install(job)
    await expect(db.$transaction(async (tx) => { await queue.enqueue(tx, job, { n: 1 }, { requestId }); throw new Error('business rule') })).rejects.toThrow('business rule')
    expect(await rowsOf(job.name)).toHaveLength(0)
    await db.$transaction((tx) => queue.enqueue(tx, job, { n: 1 }, { requestId }))
    expect(await rowsOf(job.name)).toMatchObject([{ state: 'created', data: { requestId, data: { n: 1 } } }])
  })
  it('one business event gives one job, also with 20 parallel requests', async () => {
    const job = labJob(); await install(job)
    const made = await Promise.all(Array.from({ length: 20 }, () => db.$transaction((tx) => queue.enqueue(tx, job, { n: 1 }, { requestId, dedupeKey: 'order-paid:1' }))))
    expect([made.filter((m) => m.outcome === 'created').length, made.filter((m) => m.outcome === 'exists').length, new Set(made.map((m) => m.id)).size]).toEqual([1, 19, 1])
    expect(await rowsOf(job.name)).toHaveLength(1)
  })
  it('refuses a payload that does not match its contract', async () => {
    const job = labJob(); await install(job)
    await expect(db.$transaction((tx) => queue.enqueue(tx, job, { n: 1, phone: '0912' } as never, { requestId }))).rejects.toThrow()
  })
})

describe('running jobs', () => {
  it('three workers run 150 jobs, each once', async () => {
    const job = labJob(); await install(job)
    await db.$transaction(async (tx) => { for (let n = 0; n < 150; n++) await queue.enqueue(tx, job, { n }, { requestId }) }, { timeout: 15_000 })
    const seen: number[] = []
    for (let i = 0; i < 3; i++) await work([handler(job, async (d) => { seen.push(d.n) })], { concurrency: 10 })
    await until(async () => (await rowsOf(job.name)).every((r) => r.state === 'completed'), 18_000)
    expect(seen).toHaveLength(150)
    expect(new Set(seen).size).toBe(150)
  }, 30_000)

  it('retries with a growing delay, then moves the job to the dead letter queue, without secrets in the stored error', async () => {
    const job = labJob(); await install(job)
    const at: number[] = []
    await work([handler(job, async () => { at.push(Date.now()); throw new Error('provider said no to 09123456789 at redis://:hunter2hunter2@x') })])
    await db.$transaction((tx) => queue.enqueue(tx, job, { n: 7 }, { requestId }))
    expect(await until(async () => { const d = await deadFrom(job.name); return d.length > 0 && d })).toEqual([{ data: { requestId, data: { n: 7 } } }])
    expect(at).toHaveLength(3)
    expect(at[2]! - at[1]!).toBeGreaterThan(900)
    const [row] = await rowsOf(job.name)
    expect(row).toMatchObject({ state: 'failed', retry_count: 2 })
    expect(JSON.stringify(row!.output)).not.toMatch(/09123456789|hunter2/)
  })

  it('a job that takes too long is aborted and fails', async () => {
    const job = labJob({ timeoutSeconds: 1, retryLimit: 0 }); await install(job)
    let aborted = false
    await work([handler(job, (_d, ctx) => new Promise((r) => ctx.signal.addEventListener('abort', () => { aborted = true; r() })))])
    await db.$transaction((tx) => queue.enqueue(tx, job, { n: 1 }, { requestId }))
    await until(async () => (await rowsOf(job.name))[0]?.state === 'failed')
    expect(aborted).toBe(true)
  })

  it('waits for startAfter, and a cancelled job never runs', async () => {
    const job = labJob(); await install(job)
    const seen: number[] = []
    const startAfter = new Date(Date.now() + 2_000)
    await db.$transaction((tx) => queue.enqueue(tx, job, { n: 1 }, { requestId, startAfter }))
    const { id } = await db.$transaction((tx) => queue.enqueue(tx, job, { n: 2 }, { requestId, startAfter }))
    await db.$transaction((tx) => queue.cancel(tx, job, id))
    await work([handler(job, async (d) => { expect(Date.now()).toBeGreaterThanOrEqual(startAfter.getTime() - 50); seen.push(d.n) })])
    await until(async () => (await rowsOf(job.name)).some((r) => r.state === 'completed'))
    await new Promise((r) => setTimeout(r, 1_000))
    expect(seen).toEqual([1])
    expect((await rowsOf(job.name)).map((r) => r.state).sort()).toEqual(['cancelled', 'completed'])
  })

  it('stop() lets a running job finish', async () => {
    const job = labJob(); await install(job)
    let done = false, started = false
    const w = await work([handler(job, async () => { started = true; await new Promise((r) => setTimeout(r, 1_500)); done = true })])
    await db.$transaction((tx) => queue.enqueue(tx, job, { n: 1 }, { requestId }))
    await until(async () => started)
    await w.stop()
    expect(done).toBe(true)
    expect((await rowsOf(job.name))[0]!.state).toBe('completed')
  })

  it('a schedule creates jobs and a removed schedule disappears', async () => {
    const job = labJob({ schedule: { cron: '* * * * *', timeZone: 'Asia/Tehran', payload: { n: 5 } } }); await install(job)
    const names = () => asApp(async (c) => (await c.query(`SELECT timezone FROM ${JOBS_SCHEMA}.schedule WHERE name=$1`, [job.name])).rows)
    const seen: number[] = []
    const w = await work([handler(job, async (d) => { seen.push(d.n) })])
    expect(await names()).toEqual([{ timezone: 'Asia/Tehran' }])
    await until(async () => seen.length > 0, 150_000)
    expect(seen[0]).toBe(5)
    await w.stop()
    await work([])
    expect(await names()).toEqual([])
  }, 180_000)

  it('does not start without its queue, and takes no job before it is complete', async () => {
    const ok = labJob(), missing = labJob(); await install(ok)
    await db.$transaction((tx) => queue.enqueue(tx, ok, { n: 1 }, { requestId }))
    let ran = false
    await expect(work([handler(ok, async () => { ran = true }), handler(missing, async () => undefined)])).rejects.toThrow(/queues are missing/)
    await new Promise((r) => setTimeout(r, 1_500))
    expect(ran).toBe(false)
  })

  it('a killed worker does not lose its job: another one runs it again', async () => {
    const job = labJob(); await install(job)
    await asMigrator((c) => c.query(`UPDATE ${JOBS_SCHEMA}.queue SET heartbeat_seconds=10 WHERE name=$1`, [job.name])) // 30 s in real use
    await db.$transaction((tx) => queue.enqueue(tx, job, { n: 9 }, { requestId }))
    const child = spawn(process.execPath, ['test/helpers/crashing-worker.mjs', job.name], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'] })
    await new Promise<void>((resolve, reject) => { child.once('message', () => resolve()); child.once('exit', (code) => reject(new Error(`exit ${code}`))) })
    child.kill('SIGKILL')
    expect((await rowsOf(job.name))[0]!.state).toBe('active')
    const attempts: number[] = []
    await work([handler(job, async (_d, ctx) => { attempts.push(ctx.attempt) })])
    await until(async () => (await rowsOf(job.name))[0]!.state === 'completed', 30_000)
    expect(attempts).toEqual([2])
  }, 60_000)

  it('survives losing its database connections', async () => {
    const job = labJob(); await install(job)
    const seen: number[] = []
    await work([handler(job, async (d) => { seen.push(d.n) })])
    // Only connections of this role in the test database can be ended by this role.
    await asApp((c) => c.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=current_database() AND application_name='fesgheli-worker-test' AND pid<>pg_backend_pid()`))
    await db.$transaction((tx) => queue.enqueue(tx, job, { n: 1 }, { requestId }))
    await until(async () => seen.length === 1)
  })
})

describe('rights of the runtime role', () => {
  it.each([
    ['create a queue table', `CREATE TABLE ${JOBS_SCHEMA}.x(id int)`],
    ['change a queue table', `ALTER TABLE ${JOBS_SCHEMA}.job ADD COLUMN x int`],
    ['plant SQL for the installer', `INSERT INTO ${JOBS_SCHEMA}.bam(name, version, status, table_name, command) VALUES ('x',1,'pending','x','DROP TABLE audit_logs')`],
    ['plant a table name that an upgrade would execute', `UPDATE ${JOBS_SCHEMA}.queue SET partition=true, table_name='x; DROP TABLE audit_logs'`],
    ['fake the schema version', `UPDATE ${JOBS_SCHEMA}.version SET version=1`],
  ])('cannot %s', (_n, sql) => expect(asApp((c) => c.query(sql))).rejects.toThrow(/permission denied|must be owner|fesgheli_common_table_only/))
})
