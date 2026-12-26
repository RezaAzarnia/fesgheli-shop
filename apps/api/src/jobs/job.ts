import { createHash } from 'node:crypto'
import type { QueueOptions } from 'pg-boss'
import type { ZodType } from 'zod'
import type { Permission } from '../access/permissions.js'

export const JOBS_SCHEMA = 'pgboss'
export const DEAD_LETTER = 'dead-letter'
/** For a cancelled job "j": nobody has closed it since (jobs/repair.ts). */
export const NOT_CLOSED = "NOT EXISTS (SELECT 1 FROM audit_logs a WHERE a.entity_type = 'job' AND a.entity_id = j.id::text AND a.action = 'job.close' AND a.created_at >= j.completed_on)"

/**
 * One kind of background work. The payload holds ids, never phone numbers, codes or tokens: it is stored and backed up.
 * Delivery is at least once, so every handler must give the same result when it runs twice.
 */
export interface JobDefinition<T extends object = object> {
  name: string
  payload: ZodType<T>
  /**
   * What the same event may do after its job has failed for good. The id of an event stays taken as long as its job is stored.
   * "again": a new request for it starts it afresh. For work that is safe to repeat at any time.
   * "person": it stays blocked until a person has looked (jobs/repair.ts). For everything that moves money, goods or messages.
   */
  afterFailure: 'again' | 'person'
  /** Who may decide about a failed one, for example "refunds.approve" for a refund. */
  decidedBy: Permission
  /** Retries before the job goes to the dead letter queue. Delay doubles from retryDelaySeconds up to one hour. */
  retryLimit: number
  retryDelaySeconds: number
  /** The attempt fails after this time, and its AbortSignal fires. */
  timeoutSeconds: number
  schedule?: { cron: string; timeZone: string; payload: T }
}

export const defineJob = <T extends object>(d: JobDefinition<T>): JobDefinition<T> => d

export function queueOptions(d: JobDefinition): QueueOptions & { deadLetter: string } {
  return {
    retryLimit: d.retryLimit, retryDelay: d.retryDelaySeconds, retryBackoff: true, retryDelayMax: 3_600,
    expireInSeconds: d.timeoutSeconds, heartbeatSeconds: 30, // a dead worker is noticed in about a minute
    // A sensitive event keeps its id for a year: after a week it could otherwise run a second time.
    // The same for one that nobody has started: the library deletes those without a word. The worker reports late ones.
    retentionSeconds: (d.afterFailure === 'person' ? 365 : 14) * 86_400, deleteAfterSeconds: (d.afterFailure === 'person' ? 365 : 7) * 86_400, deadLetter: DEAD_LETTER,
  }
}

/** The same business event always gives the same job id, and the primary key refuses the second one. */
export function jobIdFor(job: string, dedupeKey: string): string {
  const h = createHash('sha256').update(`${job}\n${dedupeKey}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

export interface Envelope { requestId: string; data: unknown }
