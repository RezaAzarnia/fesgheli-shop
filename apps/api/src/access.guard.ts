import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Response } from 'express'
import { AuditService } from './audit/audit.service.js'
import { CustomerSessions } from './auth/customer-sessions.js'
import { safeEqual } from './common/tokens.js'
import { AppError } from './common/problem.js'
import { ENV, type Env } from './config/env.js'
import { PrismaService } from './infra/prisma.service.js'
import { StaffSessions } from './staff/staff-sessions.js'
import { ACCESS, RECENT_PROOF_MS, type AccessRule, type AppRequest, infoOf, isAdminPath } from './access/access.js'
import { type Area, clearSessionCookie, csrfToken, readSessionCookie } from './access/cookies.js'
import { isSensitive } from './access/permissions.js'

const SAFE = new Set(['GET', 'HEAD'])

/** One guard for every route, in a fixed order: origin, session, account status, CSRF token, permission, recent proof of identity. */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector, private readonly customers: CustomerSessions, private readonly staff: StaffSessions,
    private readonly audit: AuditService, private readonly db: PrismaService, @Inject(ENV) private readonly env: Env,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>()
    const res = ctx.switchToHttp().getResponse<Response>()
    const rule = this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS, [ctx.getHandler(), ctx.getClass()])
    if (!rule) throw new AppError(403, 'FORBIDDEN', 'Not allowed')
    const area: Area = isAdminPath(req.path) ? 'admin' : 'shop'
    const changes = !SAFE.has(req.method)
    // Browsers always send Origin with a write. Subdomains count as "same site", so the cookie flag alone is not enough.
    if (changes && !(area === 'admin' ? this.env.ADMIN_ORIGINS : this.env.CORS_ORIGINS).includes(req.headers.origin ?? '')) throw new AppError(403, 'ORIGIN_REFUSED', 'Not allowed from this address')
    if (rule.kind === 'public') return true

    const token = readSessionCookie(req, area)
    const info = infoOf(req)
    const actor = token === undefined ? null : await (rule.kind === 'staff' ? this.staff : this.customers).check(token, info, changes)
    if (!actor) {
      if (token !== undefined) clearSessionCookie(res, area)
      if (rule.kind === 'customer' && rule.optional) return true
      throw new AppError(401, 'UNAUTHENTICATED', 'Sign in first')
    }
    if (changes && !safeEqual(String(req.headers['x-csrf-token'] ?? ''), csrfToken(this.env.AUTH_SECRET, area, actor.sessionId))) throw new AppError(403, 'CSRF_REFUSED', 'Reload the page and try again')
    if (actor.kind === 'customer') { req.customer = actor; return true }

    req.staff = actor
    if (rule.kind !== 'staff') throw new AppError(403, 'FORBIDDEN', 'Not allowed')
    const needs = [rule.permission, rule.also].filter((p) => p !== undefined), lacks = needs.find((p) => !actor.permissions.has(p))
    if (lacks) {
      await this.audit.staff(this.db, actor, info, { action: 'access.denied', entityType: 'permission', entityId: lacks, result: 'DENIED', reason: `${req.method} ${ctx.getClass().name}.${ctx.getHandler().name}` })
      throw new AppError(403, 'FORBIDDEN', 'Not allowed')
    }
    if ((rule.recentProof || (needs.some(isSensitive) && (changes || !rule.plainRead))) && Date.now() - actor.mfaVerifiedAt.getTime() > RECENT_PROOF_MS) throw new AppError(403, 'REAUTH_REQUIRED', 'Confirm that it is you')
    return true
  }
}
