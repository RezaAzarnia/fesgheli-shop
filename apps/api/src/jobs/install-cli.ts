import { redactText } from '../common/redact.js'
import { installJobs } from './install.js'
import { JOBS } from '../job-list.js'

try {
  const url = process.env['MIGRATE_DATABASE_URL']
  if (!url) throw new Error('MIGRATE_DATABASE_URL is not set')
  await installJobs(url, JOBS)
  process.stdout.write(`job queues ready: ${JOBS.length}\n`)
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exitCode = 1
}
