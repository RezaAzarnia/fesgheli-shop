import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger, UnprocessableEntityException, type ValidationError } from '@nestjs/common'
import type { Request, Response } from 'express'

export interface FieldError { field: string; code: string }

/** An expected failure with a stable code. The frontend maps the code to Persian text. */
export class AppError extends HttpException {
  constructor(status: number, readonly code: string, readonly title: string, readonly errors?: FieldError[]) {
    super(title, status)
  }
}

const BY_STATUS: Record<number, [string, string]> = {
  400: ['BAD_REQUEST', 'The request could not be read'],
  401: ['UNAUTHENTICATED', 'Sign in first'],
  403: ['FORBIDDEN', 'Not allowed'],
  404: ['NOT_FOUND', 'Not found'],
  405: ['METHOD_NOT_ALLOWED', 'Method not allowed'],
  409: ['CONFLICT', 'Conflict'],
  413: ['BODY_TOO_LARGE', 'The request body is too large'],
  415: ['UNSUPPORTED_MEDIA_TYPE', 'Send application/json'],
  422: ['VALIDATION_FAILED', 'Some fields are not valid'],
  429: ['RATE_LIMITED', 'Too many requests'],
  503: ['UNAVAILABLE', 'Temporarily unavailable'],
}

export function sendProblem(res: Response, status: number, code: string, title: string, errors?: FieldError[]) {
  if (res.headersSent) return void res.end()
  const requestId = String(res.getHeader('X-Request-Id') ?? '')
  res.status(status).type('application/problem+json').set('Cache-Control', 'no-store')
  res.send(JSON.stringify({ type: 'about:blank', status, code, title, requestId, ...(errors?.length ? { errors } : {}) }))
}

/** Names and rule codes only: the rejected value is never echoed. */
export function validationProblem(list: ValidationError[]): HttpException {
  const errors: FieldError[] = []
  const walk = (items: ValidationError[], path: string) => {
    for (const e of items) {
      const field = (path + e.property).slice(0, 120)
      for (const rule of Object.keys(e.constraints ?? {})) errors.push({ field, code: rule === 'whitelistValidation' ? 'UNKNOWN_FIELD' : rule.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase() })
      walk(e.children ?? [], `${field}.`)
    }
  }
  walk(list, '')
  return new AppError(422, 'VALIDATION_FAILED', BY_STATUS[422]![1], errors.slice(0, 50))
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly log = new Logger('Errors')

  catch(error: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp()
    const req = http.getRequest<Request>()
    const res = http.getResponse<Response>()
    if (error instanceof AppError) return sendProblem(res, error.getStatus(), error.code, error.title, error.errors)
    const status = statusOf(error)
    if (status >= 500 && !(error instanceof HttpException)) this.log.error({ err: error, requestId: req.id }, 'unhandled error')
    const [code, title] = BY_STATUS[status] ?? (status >= 500 ? ['INTERNAL', 'Something went wrong'] : ['BAD_REQUEST', 'The request could not be read'])
    sendProblem(res, status, code, title)
  }
}

/** Framework and body-parser errors carry a status; only client statuses are believed for plain errors. */
function statusOf(error: unknown): number {
  if (error instanceof UnprocessableEntityException) return 422
  if (error instanceof HttpException) return error.getStatus()
  const s = (error as { status?: unknown } | null)?.status
  return typeof s === 'number' && s >= 400 && s < 500 ? s : 500
}
