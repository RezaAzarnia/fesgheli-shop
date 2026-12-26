import { Inject, Injectable, Logger } from '@nestjs/common'

export const SMS_PROVIDER = Symbol('SMS_PROVIDER')

/**
 * TEMPORARY: certainly not sent, trying again is safe. PERMANENT: certainly not sent, trying again is useless.
 * UNKNOWN: may have been sent. Never sent again automatically, because that costs money and confuses the customer.
 */
export class SmsError extends Error {
  constructor(readonly kind: 'TEMPORARY' | 'PERMANENT' | 'UNKNOWN', readonly code: string) { super(`sms ${kind}: ${code}`) }
}

/** What a real provider must offer. Its adapter maps every provider error to an SmsError and follows no redirects. */
export interface SmsProvider {
  readonly name: string
  sendOtp(phone: string, code: string, signal: AbortSignal): Promise<{ messageId: string }>
}

/** NOT_TRIED: the provider is paused, nobody was asked. */
export type SmsResult = 'SENT' | 'UNKNOWN' | 'FAILED' | 'NOT_TRIED'
export interface SmsTiming { timeoutMs: number; retryDelayMs: number; pauseMs: number }
/** So many messages in a row without an answer mean that the provider is down. */
const TROUBLE = 5

@Injectable()
export class SmsService {
  private readonly log = new Logger('Sms')
  timing: SmsTiming = { timeoutMs: 5_000, retryDelayMs: 500, pauseMs: 30_000 }
  private trouble = 0
  private pausedUntil = 0

  constructor(@Inject(SMS_PROVIDER) private readonly provider: SmsProvider) {}

  /**
   * Circuit breaker, for each process by itself. While it is open nobody waits for a dead provider. After the pause one
   * message is the test and the others still wait: a failure pauses again, a success ends it. PERMANENT does not count, or bad numbers
   * could switch it on; as the answer to the test it only lets the next message be the test.
   */
  pausedMs(): number { return Math.max(0, this.pausedUntil - Date.now()) }
  private failed() { if (++this.trouble >= TROUBLE) { this.pausedUntil = Date.now() + this.timing.pauseMs; this.log.error({ provider: this.provider.name, inARow: this.trouble }, 'sms paused: the provider does not work') } }

  /** One more attempt, and only when the first one was certainly not sent. Neither the number nor the code is logged. */
  async sendOtp(phone: string, code: string, requestId: string): Promise<SmsResult> {
    const test = this.trouble >= TROUBLE
    if (test) {
      if (this.pausedMs() > 0) return 'NOT_TRIED'
      this.pausedUntil = Date.now() + this.timing.pauseMs
    }
    for (let attempt = 1; ; attempt++) {
      const t = Date.now()
      const line = { provider: this.provider.name, requestId, attempt }
      try {
        const { messageId } = await this.call(phone, code)
        this.log.log({ ...line, ms: Date.now() - t, messageId }, 'sms accepted')
        this.trouble = this.pausedUntil = 0
        return 'SENT'
      } catch (err) {
        const e = err instanceof SmsError ? err : new SmsError('UNKNOWN', 'UNEXPECTED')
        this.log.error({ ...line, ms: Date.now() - t, kind: e.kind, reason: e.code }, 'sms not confirmed')
        if (e.kind === 'PERMANENT') { if (test) this.pausedUntil = 0; return 'FAILED' }
        if (e.kind === 'UNKNOWN') { this.failed(); return 'UNKNOWN' }
        if (attempt >= 2) { this.failed(); return 'FAILED' }
        await new Promise((r) => setTimeout(r, this.timing.retryDelayMs * (1 + Math.random())))
      }
    }
  }

  private async call(phone: string, code: string) {
    const signal = AbortSignal.timeout(this.timing.timeoutMs)
    let onAbort: () => void = () => undefined
    const late = new Promise<never>((_r, reject) => { onAbort = () => reject(new SmsError('UNKNOWN', 'TIMEOUT')); signal.addEventListener('abort', onAbort) })
    try { return await Promise.race([this.provider.sendOtp(phone, code, signal), late]) } finally { signal.removeEventListener('abort', onAbort) }
  }
}
