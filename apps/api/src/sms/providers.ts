import { randomUUID } from 'node:crypto'
import { appendFile } from 'node:fs/promises'
import type { Env } from '../config/env.js'
import { SmsError, type SmsProvider } from './sms.js'

/** Development and tests only. Sends nothing: it writes the message to a private file on this computer. */
export class SandboxSms implements SmsProvider {
  readonly name = 'sandbox'
  readonly inbox: { phone: string; code: string }[] = []
  constructor(env: Env) {
    // The configuration already refuses this. A second, independent check, because a mistake here would open every account.
    if (env.NODE_ENV === 'production' || process.env['NODE_ENV'] === 'production') throw new Error('the sandbox SMS provider cannot run in production')
    this.file = env.SMS_SANDBOX_FILE
  }
  private readonly file: string | undefined

  async sendOtp(phone: string, code: string) {
    this.inbox.push({ phone, code })
    if (this.inbox.length > 500) this.inbox.shift()
    if (this.file) await appendFile(this.file, `${new Date().toISOString()} ${phone} ${code}\n`, { mode: 0o600 })
    return { messageId: `sandbox-${randomUUID()}` }
  }
}

/** The honest state while no provider has been chosen: sign-in says that SMS is not available. */
export class NoSms implements SmsProvider {
  readonly name = 'none'
  async sendOtp(): Promise<never> { throw new SmsError('PERMANENT', 'NO_PROVIDER') }
}

export const createSmsProvider = (env: Env): SmsProvider => (env.SMS_PROVIDER === 'sandbox' ? new SandboxSms(env) : new NoSms())
