import { fromPrisma, PgBoss } from 'pg-boss'
import { Prisma, type PrismaClient } from '../generated/prisma/client.js'
import type { AuditService } from '../audit/audit.service.js'
import { DEAD_LETTER, type JobDefinition, JOBS_SCHEMA, NOT_CLOSED } from './job.js'

export interface FailedJob { name: string; id: string; state: 'failed' | 'cancelled'; failedAt: Date; attempts: number; requestId: string | null; error: string | null }
export interface Decision {
  job: string; id: string
  /** Email of the staff member who decides. */
  by: string
  reason: string
  /** Only for afterFailure "person": the person has made sure, for example at the bank, that the work did not happen. */
  checked: boolean
}

/**
 * What a person does with a job that failed for good, or with a sensitive one that was cancelled: both keep their event blocked. The job keeps its id, so its event still cannot run twice;
 * pg-boss "redrive" would give it a new one. Every decision is in the audit trail, in the same transaction.
 */
export class JobRepair {
  constructor(private readonly db: PrismaClient, private readonly url: string, private readonly audit: AuditService, private readonly jobs: JobDefinition[]) {}

  list(): Promise<FailedJob[]> {
    return this.db.$queryRaw<FailedJob[]>`
      SELECT j.name, j.id::text, j.state::text AS state, j.completed_on AS "failedAt", j.retry_count + 1 AS attempts, j.data->>'requestId' AS "requestId", left(j.output->>'message', 200) AS error
      FROM pgboss.job j LEFT JOIN pgboss.job d ON d.name = ${DEAD_LETTER} AND d.source_name = j.name AND d.source_id = j.id AND d.state < 'active'
      WHERE (j.state = 'failed' AND d.id IS NOT NULL)
        OR (j.state = 'cancelled' AND j.name = ANY(${this.jobs.filter((x) => x.afterFailure === 'person').map((x) => x.name)}) AND ${Prisma.raw(NOT_CLOSED)})
      ORDER BY j.completed_on LIMIT 200`
  }

  /** One more attempt under the same id. If that fails too, the job is back in the list. */
  retry(d: Decision): Promise<void> {
    return this.decide(d, 'job.retry', async (tx, job, state) => {
      if (job.afterFailure === 'person' && !d.checked) throw new Error(`${job.name} may already have had an effect outside. Make sure that it did not, then repeat with --checked`)
      const boss = new PgBoss({ connectionString: this.url, max: 1, schema: JOBS_SCHEMA, createSchema: false, migrate: false, supervise: false, schedule: false, registerInstance: false, openTelemetry: { enabled: false } })
      boss.on('error', () => undefined) // a failure rejects the call below
      try { await boss.start(); await (state === 'failed' ? boss.retry(job.name, d.id, { db: fromPrisma(tx) }) : boss.resume(job.name, d.id, { db: fromPrisma(tx) })) } finally { await boss.stop({ graceful: false }) }
      const [now] = await tx.$queryRaw<{ state: string }[]>`SELECT state::text FROM pgboss.job WHERE name = ${job.name} AND id = ${d.id}::uuid`
      if (now?.state !== 'retry' && now?.state !== 'created') throw new Error('the job was not started')
    })
  }

  /** The work is not needed any more, or was done by hand. The job stays and keeps blocking its event. */
  close(d: Decision): Promise<void> { return this.decide(d, 'job.close', async () => undefined) }

  private async decide(d: Decision, action: string, act: (tx: Prisma.TransactionClient, job: JobDefinition, state: string) => Promise<void>) {
    const job = this.jobs.find((j) => j.name === d.job)
    if (!job) throw new Error(`unknown job: ${d.job}`)
    if (!/^[0-9a-f-]{36}$/.test(d.id)) throw new Error('the id of a job looks like 01234567-89ab-cdef-0123-456789abcdef')
    if (d.reason.trim().length < 5) throw new Error('a reason is needed')
    await this.db.$transaction(async (tx) => {
      const staff = await tx.staffUser.findUnique({ where: { email: d.by.toLowerCase() }, select: { id: true, roleCode: true, status: true, role: { select: { permissions: { where: { permissionCode: job.decidedBy } } } } } })
      if (staff?.status !== 'ACTIVE') throw new Error('--by must name an active staff member')
      if (staff.roleCode !== 'owner' && !staff.role.permissions.length) throw new Error(`this decision needs the permission ${job.decidedBy}`)
      const [row] = await tx.$queryRaw<{ state: string; busy: boolean }[]>`SELECT state::text, (started_on IS NOT NULL AND completed_on > now() - ${job.timeoutSeconds}::int * interval '1 second') AS busy FROM pgboss.job WHERE name = ${job.name} AND id = ${d.id}::uuid FOR UPDATE`
      const cancelled = row?.state === 'cancelled' && job.afterFailure === 'person'
      if (!row || (row.state !== 'failed' && !cancelled)) throw new Error(row ? `the job is ${row.state}, not failed` : 'there is no such job')
      // It may have been cancelled in the middle of its work, and a handler that waits for an answer from outside does not stop at once.
      if (cancelled && row.busy && action === 'job.retry') throw new Error(`it was cancelled while it ran and may still be running. Wait ${job.timeoutSeconds} seconds`)
      const gone = await tx.$executeRaw`DELETE FROM pgboss.job WHERE name = ${DEAD_LETTER} AND source_name = ${job.name} AND source_id = ${d.id}::uuid`
      if (!gone && !cancelled && action === 'job.close') throw new Error('this job is closed already')
      await act(tx, job, row.state)
      await this.audit.staff(tx, { id: staff.id, role: staff.roleCode }, { requestId: `cli_${d.id.slice(0, 8)}`, ip: null, userAgent: null }, { action, entityType: 'job', entityId: d.id, reason: d.reason.slice(0, 500), after: { job: job.name, checked: d.checked, was: row.state, via: 'command line' } })
    })
  }
}
