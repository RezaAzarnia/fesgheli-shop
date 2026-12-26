import 'reflect-metadata'
import { createApp } from './app.js'
import { redactText } from './common/redact.js'
import { parseEnv } from './config/env.js'

try {
  const env = parseEnv(process.env)
  const app = await createApp(env)
  await app.listen(env.PORT, env.HOST)
} catch (err) {
  process.stderr.write(`${redactText(err instanceof Error ? err.message : String(err))}\n`)
  process.exit(1)
}
