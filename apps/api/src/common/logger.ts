import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Params } from 'nestjs-pino'
import type { DestinationStream } from 'pino'
import type { Env } from '../config/env.js'
import { redact, redactText } from './redact.js'

type Req = IncomingMessage & { id?: unknown; originalUrl?: string }

/** Path only: query strings can carry codes and phone numbers. */
const pathOf = (req: Req) => redactText((req.originalUrl ?? req.url ?? '').split('?')[0]!.slice(0, 300))

export function loggerOptions(env: Env, stream?: DestinationStream): Params {
  return {
    pinoHttp: [
      {
        level: env.LOG_LEVEL,
        base: { service: 'fesgheli-api', env: env.NODE_ENV },
        timestamp: () => `,"time":"${new Date().toISOString()}"`,
        // Always generated here. An id sent by the client could be used to forge or confuse log lines.
        genReqId: (_req: IncomingMessage, res: ServerResponse) => {
          const id = `req_${randomBytes(9).toString('base64url')}`
          res.setHeader('X-Request-Id', id)
          return id
        },
        customLogLevel: (_req: IncomingMessage, res: ServerResponse, err?: Error) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
        serializers: {
          req: (req: { id: unknown; method: string; raw: Req }) => ({ id: req.id, method: req.method, path: pathOf(req.raw), ip: (req.raw as Req & { ip?: string }).ip }),
          res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
          err: (e: unknown) => redact(e),
        },
        formatters: { level: (label: string) => ({ level: label }), log: (o: Record<string, unknown>) => cleanFields(o) },
        hooks: {
          logMethod(args: unknown[], method: (...a: never[]) => void) {
            method.apply(this, args.map((a) => (typeof a === 'string' ? redactText(a) : a)) as never[])
          },
        },
      },
      stream ?? process.stdout,
    ] as Params['pinoHttp'],
  }
}

/** req, res and err have their own serializers, which run after this. */
function cleanFields(o: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'req' || k === 'res' || k === 'err' ? v : (redact({ [k]: v }) as Record<string, unknown>)[k]]))
}
