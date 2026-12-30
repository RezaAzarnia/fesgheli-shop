import { Inject, Injectable } from '@nestjs/common'
import { matchTotp, newRecoveryCodes, newTotpSecret, normaliseRecoveryCode } from '../auth/totp.js'
import { latinDigits } from '../common/digits.js'
import { decrypt, encrypt, mac } from '../common/tokens.js'
import { ENV, type Env } from '../config/env.js'
import type { Prisma, StaffUser } from '../generated/prisma/client.js'

@Injectable()
export class SecondFactor {
  constructor(@Inject(ENV) private readonly env: Env) {}

  newSecret(staffId: string) { return encrypt(this.env.DATA_ENCRYPTION_KEY, staffId, newTotpSecret()) }
  secretOf(s: Pick<StaffUser, 'id' | 'totpSecretEnc'>): Uint8Array { return decrypt(this.env.DATA_ENCRYPTION_KEY, s.id, s.totpSecretEnc!) }

  newRecoveryCodes(staffId: string) {
    const codes = newRecoveryCodes()
    return { codes, hashes: codes.map((c) => this.hash(staffId, c)) }
  }

  /** The staff row must be locked by the caller. A secret that was never confirmed opens nothing. Each authenticator step and each recovery code is accepted once. */
  async consume(tx: Prisma.TransactionClient, s: Pick<StaffUser, 'id' | 'totpSecretEnc' | 'mfaEnrolledAt' | 'totpLastStep' | 'recoveryCodeHashes'>, input: string): Promise<'totp' | 'recovery' | null> {
    const code = latinDigits(input).trim()
    if (!s.totpSecretEnc || !s.mfaEnrolledAt) return null
    if (/^\d{6}$/.test(code)) {
      const step = matchTotp(this.secretOf(s), code, Date.now())
      if (step === null || BigInt(step) <= s.totpLastStep) return null
      await tx.staffUser.update({ where: { id: s.id }, data: { totpLastStep: step }, select: { id: true } })
      return 'totp'
    }
    const hash = Buffer.from(this.hash(s.id, code))
    const left = s.recoveryCodeHashes.filter((h) => !hash.equals(h))
    if (left.length === s.recoveryCodeHashes.length) return null
    await tx.staffUser.update({ where: { id: s.id }, data: { recoveryCodeHashes: left }, select: { id: true } })
    return 'recovery'
  }

  private hash(staffId: string, code: string) { return new Uint8Array(Buffer.from(mac(this.env.DATA_ENCRYPTION_KEY, 'recovery', staffId, normaliseRecoveryCode(code)), 'base64url')) }
}

/** Reads the row and keeps it locked until the transaction ends. Always the first lock on a person: the same order everywhere prevents deadlocks. */
export async function lockStaff(tx: Prisma.TransactionClient, id: string): Promise<StaffUser | null> {
  await tx.$queryRaw`SELECT 1 FROM staff_users WHERE id = ${id}::uuid FOR NO KEY UPDATE`
  return tx.staffUser.findUnique({ where: { id } })
}
