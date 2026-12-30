import { randomInt } from 'node:crypto'
import { Logger } from '@nestjs/common'
import { AppError } from '../common/problem.js'
import { isToken, newToken } from '../common/tokens.js'
import type { Env } from '../config/env.js'
import type { PrismaService } from '../infra/prisma.service.js'

/** PENDING: it answers, and nobody has paid yet. UNKNOWN: no usable answer. The difference decides whether goods may be released (ADR 0017, 5). */
export type Answer =
  | { state: 'PAID'; receivedIrr: bigint; reference: string; maskedPan: string | null }
  | { state: 'NOT_PAID'; how: 'FAILED' | 'CANCELLED' }
  | { state: 'PENDING' } | { state: 'UNKNOWN' }
export interface StartRequest { amountIrr: bigint; orderNumber: string; expiresAt: Date }
/** What a payment company has to offer. It never decides about an order: it only answers. */
export interface Gateway {
  readonly name: string
  start(r: StartRequest): Promise<{ token: string; url: string }>
  ask(token: string): Promise<Answer>
}
export const GATEWAY = Symbol('GATEWAY')
const PATIENCE_MS = 8_000

/** No answer, a broken answer or a late one is the same thing: unknown. */
export async function ask(g: Gateway, token: string, log: Logger): Promise<Answer> {
  let timer: NodeJS.Timeout | undefined
  try { return await Promise.race([g.ask(token), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('the gateway took too long')), PATIENCE_MS) })]) } catch (err) { log.warn({ err }, 'the payment gateway gave no answer'); return { state: 'UNKNOWN' } } finally { clearTimeout(timer) }
}

export const OUTCOMES = ['PAID', 'FAILED', 'CANCELLED', 'SILENT'] as const
export type Outcome = (typeof OUTCOMES)[number]

/** Development and tests only: plays the bank. Its memory is a table, because the worker that asks it is another process. */
export class TestGateway implements Gateway {
  readonly name = 'sandbox'
  constructor(env: Env, private readonly db: PrismaService) {
    // The configuration already refuses this. A second, independent check, because a mistake here would give goods away.
    if (env.NODE_ENV === 'production' || process.env['NODE_ENV'] === 'production') throw new Error('the test payment gateway cannot run in production')
  }
  async start(r: StartRequest) {
    const token = newToken()
    await this.db.testGatewayPayment.create({ data: { token, amountIrr: r.amountIrr, orderNumber: r.orderNumber, expiresAt: r.expiresAt, reference: `T${randomInt(10 ** 11, 10 ** 12)}` }, select: { token: true } })
    return { token, url: `/payment/test/${token}` }
  }
  async ask(token: string): Promise<Answer> {
    const p = await this.db.testGatewayPayment.findUnique({ where: { token } })
    if (!p || p.outcome === 'SILENT') throw new Error('the test gateway was told to be silent')
    if (p.outcome === 'PAID') return { state: 'PAID', receivedIrr: p.receivedIrr ?? p.amountIrr, reference: p.reference, maskedPan: '603799******0000' }
    return p.outcome === 'PENDING' ? { state: 'PENDING' } : { state: 'NOT_PAID', how: p.outcome as 'FAILED' | 'CANCELLED' }
  }

  /** What its page shows and does. */
  async page(token: string) {
    const p = isToken(token) ? await this.db.testGatewayPayment.findUnique({ where: { token } }) : null
    if (!p) throw new AppError(404, 'NOT_FOUND', 'Not found')
    return { amountIrr: String(p.amountIrr), orderNumber: p.orderNumber, outcome: p.outcome, open: p.outcome === 'PENDING' && p.expiresAt > new Date() }
  }
  async decide(token: string, outcome: Outcome) {
    await this.page(token)
    const { count } = await this.db.testGatewayPayment.updateMany({ where: { token, outcome: 'PENDING', expiresAt: { gt: new Date() } }, data: { outcome } })
    if (!count) throw new AppError(409, 'INVALID_STATE', 'This payment is over')
  }
}

/** null: nothing can be paid, so the checkout is closed. */
export const createGateway = (env: Env, db: PrismaService): Gateway | null => (env.PAYMENT_PROVIDER === 'sandbox' ? new TestGateway(env, db) : null)
