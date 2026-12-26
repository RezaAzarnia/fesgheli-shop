import { type CallHandler, type ExecutionContext, Inject, Injectable, type NestInterceptor } from '@nestjs/common'
import { catchError, throwError, timeout, TimeoutError } from 'rxjs'
import { ENV, type Env } from '../config/env.js'
import { AppError } from './problem.js'

/** Answers the client in bounded time. Database work is stopped separately by statement_timeout. */
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  constructor(@Inject(ENV) private readonly env: Env) {}

  intercept(_ctx: ExecutionContext, next: CallHandler) {
    return next.handle().pipe(
      timeout(this.env.REQUEST_TIMEOUT_MS),
      catchError((e) => throwError(() => (e instanceof TimeoutError ? new AppError(503, 'REQUEST_TIMEOUT', 'The request took too long') : e))),
    )
  }
}
