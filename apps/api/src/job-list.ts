import { authCleanup } from './auth/cleanup.js'
import type { JobDefinition } from './jobs/job.js'

/** Every job in the system. The installer creates one queue for each; the worker refuses to start without a handler for each. */
export const JOBS: JobDefinition[] = [authCleanup]
