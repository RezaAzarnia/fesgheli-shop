// Started as a separate process and killed while its job runs. Uses the build, like the real worker.
import 'reflect-metadata'
import { z } from 'zod'
import { parseEnv } from '../../dist/config/env.js'
import { handler, JobWorker } from '../../dist/jobs/job-worker.js'

const { MIGRATE_DATABASE_URL: _drop, ...env } = process.env
const job = { name: process.argv[2], payload: z.any(), retryLimit: 2, retryDelaySeconds: 1, timeoutSeconds: 60 }
const run = async () => { process.send('running'); await new Promise((r) => setTimeout(r, 60_000)) }
await new JobWorker(parseEnv(env), [handler(job, run)], { pollSeconds: 0.5 }).start()
