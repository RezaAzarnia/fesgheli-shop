import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { Logger } from 'nestjs-pino'
import { AppModule } from './app.module.js'
import { redactText } from './common/redact.js'
import { parseEnv } from './config/env.js'
import { buildHandlers } from './jobs/handlers.js'
import { JobWorker } from './jobs/job-worker.js'

// Second process of the same code: runs background jobs, serves no HTTP.
try {
  const env = parseEnv(process.env)
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(env), { bufferLogs: true, abortOnError: false })
  const log = app.get(Logger)
  app.useLogger(log)
  const worker = new JobWorker(env, buildHandlers(app))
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
      await new Promise((r) => setTimeout(r, wait))
    }
  }
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exit(1)
}
