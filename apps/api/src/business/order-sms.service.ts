import { Inject, Injectable } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { notFound, stale } from '../catalog/base-lists.js'
import { PrismaService } from '../infra/prisma.service.js'
import { type Env, ENV } from '../config/env.js'
import type { SmsEvent, SmsOverviewDto, SmsTemplateDto, SmsTemplateUpdateDto } from './order-sms.dto.js'

/**
 * Order SMS templates and deduplicated delivery log (ADR 0018, 12).
 * No real SMS is ever sent until a real provider is configured and the owner enables the template.
 * Phone numbers are NOT stored in order_sms_log (privacy by design).
 */
@Injectable()
export class OrderSmsService {
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async overview(): Promise<SmsOverviewDto> {
    const [templates, logs] = await Promise.all([
      this.db.orderSmsTemplate.findMany({ orderBy: { event: 'asc' } }),
      this.db.orderSmsLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { order: { select: { number: true } } },
      }),
    ])
    return {
      provider: this.env.SMS_PROVIDER,
      templates: templates.map((t) => ({ event: t.event as SmsEvent, body: t.body, isActive: t.isActive, version: t.version, updatedAt: t.updatedAt })),
      logs: logs.map((l) => ({
        id: l.id,
        orderId: l.orderId,
        orderNumber: l.order.number,
        event: l.event as SmsEvent,
        status: l.status,
        body: l.body,
        provider: l.provider,
        error: l.error,
        createdAt: l.createdAt,
        sentAt: l.sentAt,
      })),
    }
  }

  async updateTemplate(me: StaffActor, event: string, b: SmsTemplateUpdateDto, info: RequestInfo): Promise<SmsTemplateDto> {
    const row = await this.db.change(async (tx) => {
      const before = await tx.orderSmsTemplate.findUnique({ where: { event } })
      if (!before) throw notFound()
      const { count } = await tx.orderSmsTemplate.updateMany({
        where: { event, version: b.version },
        data: { body: b.body, isActive: b.isActive, version: { increment: 1 }, updatedAt: new Date() },
      })
      if (!count) throw stale()
      const after = await tx.orderSmsTemplate.findUniqueOrThrow({ where: { event } })
      await this.audit.staff(tx, me, info, {
        action: 'sms.template.update',
        entityType: 'order_sms_template',
        entityId: event,
        before: { isActive: before.isActive },
        after: { isActive: after.isActive },
      })
      return after
    })
    return { event: row.event as SmsEvent, body: row.body, isActive: row.isActive, version: row.version, updatedAt: row.updatedAt }
  }
}

/** Render an order SMS template safely using only explicit placeholders. */
export function renderSmsTemplate(template: string, vars: { number: string; tracking?: string | null }): string {
  return template.replaceAll('{number}', vars.number).replaceAll('{tracking}', vars.tracking ?? '-')
}
