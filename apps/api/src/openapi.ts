import 'reflect-metadata'
import { writeFileSync } from 'node:fs'
import { buildOpenApi, createApp } from './app.js'
import { parseEnv } from './config/env.js'

// Writes openapi.json from the code. Needs no database: CI compares the result with the committed file.
const secret = 'x'.repeat(32)
const env = parseEnv({ NODE_ENV: 'development', LOG_LEVEL: 'silent', DATABASE_URL: `postgresql://none:${secret}@127.0.0.1:1/none`, REDIS_URL: `redis://:${secret}@127.0.0.1:1/0`, REDIS_KEY_PREFIX: 'openapi:', AUTH_SECRET: '0123456789abcdef'.repeat(4), DATA_ENCRYPTION_KEY: 'fedcba9876543210'.repeat(4) })
const app = await createApp(env)
writeFileSync(new URL('../openapi.json', import.meta.url), `${JSON.stringify(buildOpenApi(app), null, 2)}\n`)
process.exit(0)
