import { redact } from './redact.js'

/** Node prints an error nobody caught as it is, with everything in its message. This prints the cleaned form and stops. */
export function exitCleanly(): void {
  process.on('uncaughtException', (err) => {
    process.stderr.write(`${JSON.stringify({ level: 'fatal', time: new Date().toISOString(), msg: 'uncaught error', err: redact(err) })}\n`)
    process.exit(1)
  })
}
