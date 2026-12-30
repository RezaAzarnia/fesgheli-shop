import { createParamDecorator, type ExecutionContext, Injectable, type OnModuleInit, SetMetadata } from '@nestjs/common'
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core'
import type { Request } from 'express'
import type { Permission } from './permissions.js'

/** Who may call a route. Every route must have exactly one of these; the API does not start otherwise. */
export type AccessRule =
  | { kind: 'public' }
  | { kind: 'customer'; optional?: boolean }
  | { kind: 'staff'; permission?: Permission; also?: Permission; recentProof?: boolean; plainRead?: boolean }
export const ACCESS = 'access-rule'
/** How long a proof of identity counts as recent: the password, or the code where the second factor is on. */
export const RECENT_PROOF_MS = 10 * 60_000

export const Public = () => SetMetadata(ACCESS, { kind: 'public' } satisfies AccessRule)
export const CustomerOnly = () => SetMetadata(ACCESS, { kind: 'customer' } satisfies AccessRule)
/** Works signed in and signed out; the handler sees which. */
export const MaybeCustomer = () => SetMetadata(ACCESS, { kind: 'customer', optional: true } satisfies AccessRule)
/** A sensitive permission also needs a recent proof of identity, for reading too (exports are reads). "plainRead" is for lists that may be seen without. "also" is a second permission that is needed as well. "recentProof" asks for the recent proof although the permission is not a sensitive one. */
export const Staff = (permission: Permission, o: { plainRead?: boolean; also?: Permission; recentProof?: boolean } = {}) => SetMetadata(ACCESS, { kind: 'staff', permission, ...o } satisfies AccessRule)
/** Any signed-in staff member, for their own account only. */
export const AnyStaff = (o: { recentProof?: boolean } = {}) => SetMetadata(ACCESS, { kind: 'staff', ...o } satisfies AccessRule)

export interface CustomerActor { kind: 'customer'; id: string; sessionId: string; phone: string; firstName: string | null; lastName: string | null }
export interface StaffActor { kind: 'staff'; id: string; sessionId: string; email: string; fullName: string; role: string; permissions: ReadonlySet<Permission>; mfaVerifiedAt: Date; mfaEnabled: boolean }
export type AppRequest = Request & { customer?: CustomerActor; staff?: StaffActor }

/** What is recorded with every event. Comes from the connection, never from the body. */
export interface RequestInfo { requestId: string; ip: string | null; userAgent: string | null }
export const infoOf = (req: Request): RequestInfo => ({ requestId: String(req.id), ip: req.ip ?? null, userAgent: req.get('user-agent')?.replace(/[^\x20-\x7e]/g, '').slice(0, 300) || null })

const requestOf = (ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>()
const must = <T>(v: T | undefined): T => { if (!v) throw new Error('this route has no signed-in actor'); return v }
export const Me = createParamDecorator((_d: unknown, ctx: ExecutionContext) => must(requestOf(ctx).customer))
export const MeStaff = createParamDecorator((_d: unknown, ctx: ExecutionContext) => must(requestOf(ctx).staff))
export const Info = createParamDecorator((_d: unknown, ctx: ExecutionContext) => infoOf(requestOf(ctx)))

/** First folder after /api/v1 decides the area: its cookie, its allowed origins, its CORS list. */
export const isAdminPath = (path: string) => /^\/api\/v\d+\/admin(\/|$)/i.test(path)

export interface RouteInfo { name: string; admin: boolean; rule: AccessRule | undefined }

@Injectable()
export class RouteRules implements OnModuleInit {
  constructor(private readonly discovery: DiscoveryService, private readonly scanner: MetadataScanner, private readonly reflector: Reflector) {}

  list(): RouteInfo[] {
    return this.discovery.getControllers().flatMap(({ metatype, instance }) => {
      if (!metatype || !instance) return []
      const proto = Object.getPrototypeOf(instance) as Record<string, () => unknown>
      const path = [Reflect.getMetadata('path', metatype) as string | string[]].flat()
      return this.scanner.getAllMethodNames(proto).filter((m) => Reflect.hasMetadata('path', proto[m]!)).map((m) => ({
        name: `${metatype.name}.${m}`, admin: path.some((p) => /^\/?admin(\/|$)/i.test(p)), rule: this.reflector.getAllAndOverride<AccessRule | undefined>(ACCESS, [proto[m]!, metatype as never]),
      }))
    })
  }

  onModuleInit() {
    for (const r of this.list()) {
      if (!r.rule) throw new Error(`route ${r.name} has no access rule`)
      if (r.rule.kind === 'staff' && !r.admin) throw new Error(`staff route ${r.name} must be under /admin`)
      if (r.rule.kind === 'customer' && r.admin) throw new Error(`admin route ${r.name} cannot be for customers`)
    }
  }
}
