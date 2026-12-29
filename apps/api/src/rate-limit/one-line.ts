import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common'
import type { Request, Response } from 'express'
import { defer, lastValueFrom } from 'rxjs'
import { AppError } from '../common/problem.js'
import { ipSubject } from './rate-limiter.js'

/** So many questions of one address are worked on at a time, in each process. The database has 6 connections for the shop: some stay free for others most of the time (a list of goods asks two at once); what that is worth is measured in test/speed. */
const AT_ONCE = 4
/** More than two budgets of SHOP_READS_PER_10_SECONDS never wait; this holds when Redis is down and nothing is counted. */
const WAITING = 240

/** A line for each address: who asks much at once waits for the own questions, not everybody else. */
export class Lines {
  private readonly lines = new Map<string, { busy: number; waiting: Set<() => void> }>()
  constructor(private readonly atOnce: number, private readonly longest: number) {}

  /** The answer is what ends the turn. null: too many wait already. */
  async enter(who: string): Promise<(() => void) | null> {
    const line = this.lines.get(who) ?? { busy: 0, waiting: new Set() }; this.lines.set(who, line)
    if (line.busy < this.atOnce) line.busy++
    else if (line.waiting.size >= this.longest) return null
    else await new Promise<void>((turn) => line.waiting.add(turn)) // the turn is handed over, so "busy" stays
    return () => {
      const [next] = line.waiting
      if (next) { line.waiting.delete(next); next() } else if (--line.busy === 0) this.lines.delete(who)
    }
  }
}

/**
 * For what everybody reads. The turn ends when the work ends, not when the visitor hangs up or the time is over:
 * the database goes on until then, and otherwise hanging up at once would be a way around the line.
 */
@Injectable()
export class OneLine implements NestInterceptor {
  private readonly lines = new Lines(AT_ONCE, WAITING)

  intercept(ctx: ExecutionContext, next: CallHandler) {
    const http = ctx.switchToHttp(), res = http.getResponse<Response>()
    return defer(async () => {
      const leave = await this.lines.enter(ipSubject(http.getRequest<Request>().ip))
      if (!leave) throw new AppError(429, 'RATE_LIMITED', 'Too many requests', undefined, 5)
      try { return res.closed || res.headersSent ? undefined : await lastValueFrom(next.handle(), { defaultValue: undefined }) } finally { leave() }
    })
  }
}
