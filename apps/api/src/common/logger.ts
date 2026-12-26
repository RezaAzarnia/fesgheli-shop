import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { format } from 'node:util'
import type { Params } from 'nestjs-pino'
import { pinoHttp } from 'pino-http'
import { type Bindings, type DestinationStream, type Logger, pino } from 'pino'
import type { Env } from '../config/env.js'
import { redact, redactText } from './redact.js'

type Req = IncomingMessage & { id?: unknown; originalUrl?: string }

/** %30%39 is 09: what stands behind the encoding is what must be cleaned. Twice, because proxies encode again. Never fails on bad input. */
const decoded = (path: string) => path.replace(/(?:%[\da-f]{2})+/gi, (s) => Buffer.from(s.replaceAll('%', ''), 'hex').toString('utf8'))
/** Path only: query strings can carry codes and phone numbers. */
export const pathOf = (req: Pick<Req, 'originalUrl' | 'url'>) => redactText(decoded(decoded((req.originalUrl ?? req.url ?? '').split('?')[0]!))).slice(0, 300)

/** Request ids and the request log. Mounted before everything else, so refused requests can be traced too. */
export const requestLog = (env: Env, stream?: DestinationStream) => pinoHttp(...(loggerOptions(env, stream).pinoHttp as unknown as Parameters<typeof pinoHttp>))

export const newRequestId = () => `req_${randomBytes(9).toString('base64url')}`

export function loggerOptions(env: Env, stream?: DestinationStream): Params {
  return {
    useExisting: true, // requestLog has already given the request its logger
    pinoHttp: [
      {
        logger: cleanLogger(env, stream),
        // Always generated here. An id sent by the client could be used to forge or confuse log lines.
        genReqId: (_req: IncomingMessage, res: ServerResponse) => {
          const id = newRequestId()
          res.setHeader('X-Request-Id', id)
          return id
        },
        customLogLevel: (_req: IncomingMessage, res: ServerResponse, err?: Error) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
        serializers: {
          req: (req: { id: unknown; method: string; raw: Req }) => ({ id: req.id, method: req.method, path: pathOf(req.raw), ip: (req.raw as Req & { ip?: string }).ip }),
          res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
          err: (e: { raw?: unknown }) => redact(e?.raw ?? e), // pino-http hands over a copy without the type of the error
        },
      },
    ] as Params['pinoHttp'],
  }
}

/** Every way into a log line goes through redact.ts: fields, the finished message, errors, and the fields of child loggers. */
export function cleanLogger(env: Env, stream?: DestinationStream): Logger {
  const logger = pino({
    level: env.LOG_LEVEL,
    base: { service: 'fesgheli-api', env: env.NODE_ENV },
    timestamp: () => `,"time":"${new Date().toISOString()}"`,
    serializers: { err: (e: unknown) => redact(e) },
    formatters: { level: (label: string) => ({ level: label }), log: (o: Record<string, unknown>) => cleanFields(o) },
    hooks: {
      logMethod(args: unknown[], method: (...a: never[]) => void) {
        const [first] = args
        const fields = first !== null && typeof first === 'object' ? [first instanceof Error ? { err: first } : first] : []
        // Without a text of its own, pino copies the message of the error, which no serializer cleans.
        const err = (fields[0] as { err?: { message?: unknown } } | undefined)?.err
        const [text, ...values] = fields.length ? args.slice(1) : args
        const message = text === undefined ? (err?.message === undefined ? undefined : String(err.message))
          // Filled in first and cleaned as a whole: "code %s" and "123456" say nothing on their own.
          : formatClean([text, ...values])
        method.apply(this, [...fields, ...(message === undefined ? [] : [redactText(message)])] as never[])
      },
    },
  }, stream ?? process.stdout)
  // pino has no formatter for the fields of a child. Children inherit these two, so theirs are cleaned too.
  const child = logger.child
  logger.child = function (this: Logger, fields: Bindings, options?: object) { return child.call(this, cleanFields(fields), options as never) } as typeof logger.child
  const setBindings = logger.setBindings
  logger.setBindings = function (this: Logger, fields: Bindings) { setBindings.call(this, cleanFields(fields)) }
  return logger
}

/** Objects are cleaned by field name before they become text. Nest adds an undefined value to some calls. */
export function formatClean(values: unknown[]): string {
  const end = values.findLastIndex((v) => v !== undefined) + 1
  return format(...values.slice(0, end).map((v) => (v !== null && typeof v === 'object' ? redact(v) : v)))
}

/** req, res and err have their own serializers, which run after this. */
function cleanFields(o: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'req' || k === 'res' || k === 'err' ? v : (redact({ [k]: v }) as Record<string, unknown>)[k]]))
}
