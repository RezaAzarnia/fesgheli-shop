// What happens to a business event whose job has failed for good: harmless work may start again, sensitive work waits for a person.
import type { NestExpressApplication } from '@nestjs/platform-express'
import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { AuditService } from '../../src/audit/audit.service.js'
import { PrismaService } from '../../src/infra/prisma.service.js'
import { type JobDefinition, queueOptions } from '../../src/jobs/job.js'
import { JobQueue } from '../../src/jobs/job-queue.js'
import { handler, JobWorker } from '../../src/jobs/job-worker.js'
import { JOBS } from '../../src/jobs/registry.js'
import { type Decision, JobRepair } from '../../src/jobs/repair.js'
import { asApp, asMigrator, startApp, testEnv } from '../helpers/app.js'
import { deadFrom, install, labJob, rowsOf, until } from '../helpers/jobs.js'

let app: NestExpressApplication, db: PrismaService, queue: JobQueue
const workers: JobWorker[] = [], email = `repair-${randomUUID().slice(0, 8)}@fesgheli.test`
beforeAll(async () => {
  ({ app } = await startApp()); db = app.get(PrismaService); queue = app.get(JobQueue)
  await asMigrator((c) => c.query(`INSERT INTO staff_users(email, full_name, role_code, status, password_hash, totp_secret_enc, mfa_enrolled_at) VALUES ($1,'Test Person','finance','ACTIVE','$argon2id$test','x',now()), ($2,'Test Person','finance','INVITED',NULL,NULL,NULL), ($3,'Test Person','content','ACTIVE','$argon2id$test','x',now())`, [email, `invited-${email}`, `content-${email}`]))
})
// After each test: every worker holds up to four connections, and the server has 60 for everyone.
afterEach(async () => { await Promise.all(workers.splice(0).map((w) => w.stop(2_000).catch(() => undefined))) })
afterAll(() => app.close())
const work = async (job: JobDefinition<{ n: number }>, run: () => Promise<void>) => { const w = new JobWorker(testEnv(), [handler(job, run)], { pollSeconds: 0.5, superviseSeconds: 1 }); workers.push(w); await w.start(); return w }
const send = (job: JobDefinition<{ n: number }>, n = 1) => db.$transaction((tx) => queue.enqueue(tx, job, { n }, { requestId: 'req_test', dedupeKey: 'refund:1' }))
const repairOf = (job: JobDefinition<{ n: number }>) => new JobRepair(db, process.env.DATABASE_URL!, app.get(AuditService), [job as unknown as JobDefinition])
const decision = (job: { name: string }, id: string, over: Partial<Decision> = {}): Decision => ({ job: job.name, id, by: email, reason: 'bank says it was not paid', checked: true, ...over })
/** A job that has failed for good, and whether its work succeeds from now on. */
async function failed(afterFailure: 'again' | 'person') {
  const job = labJob({ afterFailure, retryLimit: 0 }), state = { works: false, runs: 0 }; await install(job)
  await work(job, async () => { state.runs++; if (!state.works) throw new Error('provider said no') })
  const { id } = await send(job)
  await until(async () => (await deadFrom(job.name)).length === 1)
  return { job, id, state }
}

describe('the same event after a failure for good', () => {
  it('harmless work starts afresh, once, also for 20 requests at the same moment, and nothing waits for a person any more', async () => {
    const { job, id, state } = await failed('again'); state.works = true
    const r = await Promise.all(Array.from({ length: 20 }, () => send(job, 2)))
    expect([r.filter((x) => x.outcome === 'again').length, r.filter((x) => x.outcome === 'exists').length]).toEqual([1, 19])
    await until(async () => (await rowsOf(job.name))[0]?.state === 'completed')
    expect(await rowsOf(job.name)).toMatchObject([{ id, data: { data: { n: 2 } } }])
    expect([state.runs, await deadFrom(job.name)]).toEqual([2, []])
    expect((await send(job)).outcome).toBe('exists') // done is done
  })
  it('sensitive work does not run again, however often it is asked for', async () => {
    const { job, id, state } = await failed('person'); state.works = true
    const r = await Promise.all(Array.from({ length: 10 }, () => send(job)))
    expect(r).toEqual(Array(10).fill({ id, outcome: 'held' }))
    await new Promise((x) => setTimeout(x, 1_500))
    expect([state.runs, (await deadFrom(job.name)).length]).toEqual([1, 1])
  })
  it('sensitive work is kept for a year, done or still waiting; other work for a week or two', () => {
    const days = (a: 'again' | 'person') => { const o = queueOptions(labJob({ afterFailure: a }) as never); return [o.deleteAfterSeconds! / 86_400, o.retentionSeconds! / 86_400] }
    expect([days('person'), days('again')]).toEqual([[365, 365], [7, 14]])
  })
  it('a cancelled sensitive job is not started again by the event; a person can run it or close it', async () => {
    const job = labJob({ afterFailure: 'person' }), repair = repairOf(job); await install(job); let runs = 0
    const { id } = await send(job), cancel = () => db.$transaction((tx) => queue.cancel(tx, job, id)), listed = async () => (await repair.list()).filter((j) => j.id === id).map((j) => j.state)
    await cancel()
    expect([(await send(job)).outcome, await listed()]).toEqual(['held', ['cancelled']])
    await expect(repair.retry(decision(job, id, { checked: false }))).rejects.toThrow('--checked')
    await repair.close(decision(job, id)); expect([await listed(), (await send(job)).outcome]).toEqual([[], 'held'])
    await repair.retry(decision(job, id)) // a second thought
    await cancel(); expect(await listed()).toEqual(['cancelled']) // the old "close" does not hide a new cancellation
    await repair.retry(decision(job, id)); await work(job, async () => { runs++ })
    await until(async () => (await rowsOf(job.name))[0]?.state === 'completed')
    expect([runs, await listed()]).toEqual([1, []])
  })
  it('a sensitive job that was cancelled while it ran is reported, and cannot run a second time beside itself', async () => {
    const job = labJob({ afterFailure: 'person', timeoutSeconds: 2 }), lines: unknown[] = []; await install(job); let started = 0, release = () => undefined as void
    const w = await work(job, () => { started++; return new Promise<void>((r) => { release = r }) }), { id } = await send(job)
    await until(async () => started === 1); await db.$transaction((tx) => queue.cancel(tx, job, id))
    await expect(repairOf(job).retry(decision(job, id))).rejects.toThrow('may still be running')
    ;(w as unknown as { log: { error: (...a: unknown[]) => void } }).log.error = (...a) => { lines.push(a[1]) }
    await w.report(); expect(lines).toContain('sensitive jobs were cancelled and wait for a person')
    release(); await new Promise((r) => setTimeout(r, 2_200)); await repairOf(job).retry(decision(job, id))
    await until(async () => started === 2); release()
  })
  it('a job that is due but that nobody runs is reported', async () => {
    const waiting = labJob({ afterFailure: 'person' }), other = labJob(), lines: unknown[][] = []; await install(waiting, other); await send(waiting)
    const w = new JobWorker(testEnv(), [handler(other, async () => undefined)], { pollSeconds: 0.5, superviseSeconds: 1, lateSeconds: 0 }); workers.push(w); await w.start()
    ;(w as unknown as { log: { error: (...a: unknown[]) => void } }).log.error = (...a) => { lines.push(a) }
    await until(async () => { await w.report(); return lines.some(([o, m]) => (o as { job?: string }).job === waiting.name && m === 'jobs are due but nobody runs them') })
  })
  it('a rolled back transaction leaves the failed job as it was', async () => {
    const { job, id } = await failed('again')
    await expect(db.$transaction(async (tx) => { await queue.enqueue(tx, job, { n: 9 }, { requestId: 'req_test', dedupeKey: 'refund:1' }); throw new Error('business rule') })).rejects.toThrow('business rule')
    expect(await rowsOf(job.name)).toMatchObject([{ id, state: 'failed', data: { data: { n: 1 } } }])
    expect(await deadFrom(job.name)).toHaveLength(1)
  })
})

describe('a person decides', () => {
  const audit = (id: string) => asApp(async (c) => (await c.query('SELECT action, actor_role, reason, after FROM audit_logs WHERE entity_id=$1 ORDER BY id', [id])).rows)
  it('sees it, runs it once more under the same id, and leaves a trace', async () => {
    const { job, id, state } = await failed('person'), repair = repairOf(job)
    expect((await repair.list()).filter((j) => j.name === job.name)).toMatchObject([{ id, attempts: 1, requestId: 'req_test', error: 'provider said no' }])
    state.works = true
    await repair.retry(decision(job, id))
    await until(async () => (await rowsOf(job.name))[0]?.state === 'completed')
    expect([state.runs, (await rowsOf(job.name)).length, await deadFrom(job.name)]).toEqual([2, 1, []])
    expect((await send(job)).outcome).toBe('exists')
    expect(await audit(id)).toEqual([{ action: 'job.retry', actor_role: 'finance', reason: 'bank says it was not paid', after: { job: job.name, checked: true, was: 'failed', via: 'command line' } }])
  })
  it('two people at the same moment: one attempt', async () => {
    const { job, id, state } = await failed('person'), r = await Promise.allSettled(Array.from({ length: 5 }, () => repairOf(job).retry(decision(job, id))))
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    await until(async () => (await deadFrom(job.name)).length === 1) // failed again: back in the list
    expect(state.runs).toBe(2)
  })
  it('closes it: nothing waits any more, and the event stays blocked', async () => {
    const { job, id } = await failed('person'), repair = repairOf(job)
    await repair.close(decision(job, id, { reason: 'paid by hand 09123456789' }))
    expect([(await repair.list()).some((j) => j.id === id), (await send(job)).outcome]).toEqual([false, 'held'])
    expect((await audit(id))[0].reason).not.toContain('09123456789')
    await expect(repair.close(decision(job, id))).rejects.toThrow('closed already')
  })
  it.each([
    ['without having checked', { checked: false }, /--checked/],
    ['without a reason', { reason: ' ' }, /reason/],
    ['as somebody unknown', { by: 'nobody@fesgheli.test' }, /active staff/],
    ['as somebody who is only invited', { by: `invited-${email}` }, /active staff/],
    ['as somebody without the right for it', { by: `content-${email}` }, /refunds.approve/],
    ['for an unknown job', { job: 'x' }, /unknown job/],
    ['for a job that does not exist', { id: randomUUID() }, /no such job/],
    ['with a wrong id', { id: "' OR 1=1" }, /id of a job/],
  ])('is refused %s, and nothing changes', async (_n, over, message) => {
    const job = labJob({ afterFailure: 'person' }); await install(job); const { id } = await send(job)
    await asMigrator((c) => c.query(`UPDATE pgboss.job SET state='failed', completed_on=now() WHERE id=$1`, [id]))
    await expect(repairOf(job).retry(decision(job, id, over))).rejects.toThrow(message)
    expect([(await rowsOf(job.name))[0]!.state, await audit(id)]).toEqual(['failed', []])
  })
  it('cannot restart a job that is running or done', async () => {
    const job = labJob({ afterFailure: 'person' }); await install(job); const { id } = await send(job)
    await expect(repairOf(job).retry(decision(job, id))).rejects.toThrow('not failed')
  })
})

it('every registered job says what happens after a failure', () => { for (const j of JOBS) expect(['again', 'person']).toContain(j.afterFailure) })
