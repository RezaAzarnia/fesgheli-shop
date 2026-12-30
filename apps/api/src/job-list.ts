import { authCleanup } from './auth/cleanup.js'
import { inventoryCheck } from './inventory/inventory-jobs.js'
import type { JobDefinition } from './jobs/job.js'
import { cartsCleanup, ordersSettle } from './orders/order-jobs.js'
import { mediaCleanup, mediaProcess } from './media/media-jobs.js'

/** Every job in the system. The installer creates one queue for each; the worker refuses to start without a handler for each. */
export const JOBS: JobDefinition[] = [authCleanup, mediaProcess, mediaCleanup, inventoryCheck, cartsCleanup, ordersSettle]
