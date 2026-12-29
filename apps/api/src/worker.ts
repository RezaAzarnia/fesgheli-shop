import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { Logger } from 'nestjs-pino'
import { AppModule } from './app.module.js'
import { exitCleanly } from './common/fatal.js'
import { redactText } from './common/redact.js'
import { startupLogger } from './common/startup-logger.js'
import { parseEnv } from './config/env.js'
import { buildHandlers } from './job-handlers.js'
import { PrismaService } from './infra/prisma.service.js'
import { JobWorker } from './jobs/job-worker.js'
import { renewAll } from './search/search-text.js'

// Second process of the same code: runs background jobs, serves no HTTP.
exitCleanly()
try {
  const env = parseEnv(process.env)
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(env), { logger: startupLogger, bufferLogs: true, abortOnError: false })
  const log = app.get(Logger)
  app.useLogger(log)
  const handlers = buildHandlers(app)
  let worker = new JobWorker(env, handlers)
  let stopping = false
  const stop = async () => {
    if (stopping) return
    stopping = true
    await worker.stop().catch(() => undefined)
    await app.close()
    process.exit(0)
  }
  for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => void stop())
  for (let wait = 1_000; !stopping; wait = Math.min(wait * 2, 30_000)) {
    try { await worker.start(); break } catch (err) {
      log.error({ err }, 'the worker cannot start yet')
      // A half-started worker is thrown away. Starting it again would add a second set of pollers, and it would look healthy.
      await worker.stop(0).catch(() => undefined)
      worker = new JobWorker(env, handlers)
      await new Promise((r) => setTimeout(r, wait))
    }
  }
  // Every release starts a worker: goods from before the search, or from before a change of fold.ts, are then found without anybody having to think of it.
  if (!stopping) await renewAll(app.get(PrismaService)).then((n) => { if (n) log.warn({ products: n }, 'search texts were not up to date and were written again') }, (err: unknown) => log.error({ err }, 'the search texts could not be written again'))
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exit(1)
}
