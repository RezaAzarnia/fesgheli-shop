import pg from 'pg'
import { PgBoss } from 'pg-boss'
import { DEAD_LETTER, type JobDefinition, JOBS_SCHEMA, queueOptions } from './job.js'

/**
 * Creates or upgrades the queue tables and queues. Runs with the migration role, as a part of "npm run migrate".
 * The schema itself is created by the environment setup, so this role needs no right on the database.
 */
export async function installJobs(migratorUrl: string, jobs: JobDefinition[]): Promise<void> {
  const boss = new PgBoss({ connectionString: migratorUrl, schema: JOBS_SCHEMA, createSchema: false, supervise: false, schedule: false, registerInstance: false, openTelemetry: { enabled: false } })
  const errors: Error[] = []
  boss.on('error', (e) => errors.push(e))
  try {
    await boss.start()
    const have = new Set((await boss.getQueues()).map((q) => q.name))
    const wanted: [string, object][] = [[DEAD_LETTER, { retentionSeconds: 365 * 86_400, retryLimit: 0 }], ...jobs.map((j): [string, object] => [j.name, queueOptions(j)])]
    for (const [name, options] of wanted) await (have.has(name) ? boss.updateQueue(name, options) : boss.createQueue(name, options))
    await indexesReady(migratorUrl)
  } finally { await boss.stop({ graceful: false }) }
  if (errors.length) throw errors[0]!

  const c = new pg.Client({ connectionString: migratorUrl })
  await c.connect()
  try {
    // The runtime may work with jobs. It may not change the tables, nor write "bam": SQL text that the installer runs.
    await c.query(`
      BEGIN;
      REVOKE ALL ON SCHEMA ${JOBS_SCHEMA} FROM PUBLIC;
      REVOKE ALL ON ALL TABLES IN SCHEMA ${JOBS_SCHEMA} FROM fesgheli_runtime;
      GRANT USAGE ON SCHEMA ${JOBS_SCHEMA} TO fesgheli_runtime;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${JOBS_SCHEMA} TO fesgheli_runtime;
      REVOKE INSERT, UPDATE, DELETE ON ${JOBS_SCHEMA}.bam, ${JOBS_SCHEMA}.version FROM fesgheli_runtime;
      GRANT UPDATE (cron_on, flow_on, reindex_on, monitor_backoff_on) ON ${JOBS_SCHEMA}.version TO fesgheli_runtime;
      -- pg-boss runs SQL built from these two columns when it upgrades. We use no partitions, so only this value is ever right.
      ALTER TABLE ${JOBS_SCHEMA}.queue DROP CONSTRAINT IF EXISTS fesgheli_common_table_only;
      ALTER TABLE ${JOBS_SCHEMA}.queue ADD CONSTRAINT fesgheli_common_table_only CHECK (NOT partition AND table_name = 'job_common');
      COMMIT`)
  } finally { await c.end() }
}

/** An upgrade builds its indexes in the background, and only this process may do that. Wait, or they would never exist. */
async function indexesReady(url: string): Promise<void> {
  const c = new pg.Client({ connectionString: url })
  await c.connect()
  try {
    for (let i = 0; i < 1_200; i++) {
      const { rows } = await c.query(`SELECT count(*) FILTER (WHERE status = 'failed')::int AS failed, count(*) FILTER (WHERE status NOT IN ('failed', 'completed'))::int AS open FROM ${JOBS_SCHEMA}.bam`)
      if (rows[0].failed) throw new Error('an index of the job tables could not be built; see pgboss.bam')
      if (!rows[0].open) return
      await new Promise((r) => setTimeout(r, 500))
    }
    throw new Error('the indexes of the job tables are not ready after 10 minutes')
  } finally { await c.end() }
}
