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

export type SmsResult = 'SENT' | 'UNKNOWN' | 'FAILED'
export interface SmsTiming { timeoutMs: number; retryDelayMs: number }

@Injectable()
export class SmsService {
  private readonly log = new Logger('Sms')
  timing: SmsTiming = { timeoutMs: 5_000, retryDelayMs: 500 }

  constructor(@Inject(SMS_PROVIDER) private readonly provider: SmsProvider) {}

  /** One more attempt, and only when the first one was certainly not sent. Neither the number nor the code is logged. */
  async sendOtp(phone: string, code: string, requestId: string): Promise<SmsResult> {
    for (let attempt = 1; ; attempt++) {
      const t = Date.now()
      const line = { provider: this.provider.name, requestId, attempt }
      try {
        const { messageId } = await this.call(phone, code)
        this.log.log({ ...line, ms: Date.now() - t, messageId }, 'sms accepted')
        return 'SENT'
      } catch (err) {
        const e = err instanceof SmsError ? err : new SmsError('UNKNOWN', 'UNEXPECTED')
        this.log.error({ ...line, ms: Date.now() - t, kind: e.kind, reason: e.code }, 'sms not confirmed')
        if (e.kind === 'UNKNOWN') return 'UNKNOWN'
        if (e.kind === 'PERMANENT' || attempt >= 2) return 'FAILED'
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
