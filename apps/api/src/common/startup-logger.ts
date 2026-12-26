import { format } from 'node:util'
import type { LoggerService } from '@nestjs/common'
import { redact, redactText } from './redact.js'

const write = (level: string) => (message: unknown, ...rest: unknown[]) =>
  void process.stderr.write(`${JSON.stringify({ level, time: new Date().toISOString(), msg: redactText(format(...[message, ...rest].map((v) => (v !== null && typeof v === 'object' ? JSON.stringify(redact(v)) : v)))) })}\n`)

/** For the time before the real logger exists. Nest's own one prints a failed start as it is, with passwords from connection errors. */
export const startupLogger: LoggerService = { log: write('info'), warn: write('warn'), error: write('error'), fatal: write('fatal'), debug: () => undefined, verbose: () => undefined }
