import { Inject, Injectable, Logger } from '@nestjs/common'
import type { RequestInfo, StaffActor } from '../access/access.js'
import { AuditService } from '../audit/audit.service.js'
import { notFound, stale } from '../catalog/base-lists.js'
import { type Env, ENV } from '../config/env.js'
import { PrismaService } from '../infra/prisma.service.js'
import { today } from './days.js'
import type { SmsEvent, SmsOverviewDto, SmsTemplateDto, SmsTemplateUpdateDto } from './order-sms.dto.js'

/** Order SMS may consume at most 20% of the daily SMS budget so sign-in OTP codes keep 80% (ADR 0018, 12). */
export const ORDER_SMS_BUDGET_SHARE = 0.2
export const maxOrderSmsPerDay = (dailyLimit: number) => Math.max(1, Math.floor(dailyLimit * ORDER_SMS_BUDGET_SHARE))

/**
 * Order SMS templates, outbox queueing, and deduplicated delivery log (ADR 0018, 12).
 * No real SMS is ever sent until a real provider is configured and the owner enables the template.
 * Phone numbers are NOT stored in order_sms_log (privacy by design).
 */
@Injectable()
export class OrderSmsService {
  private readonly log = new Logger('OrderSms')
  constructor(
    private readonly db: PrismaService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Queue an order status SMS idempotently. No-op if SMS_PROVIDER is 'none' or template is disabled. */
  async queue(orderId: string, event: SmsEvent, vars: { number: string; tracking?: string | null }): Promise<'QUEUED' | 'DISABLED' | 'NO_PROVIDER' | 'BUDGET_FULL' | 'DUPLICATE'> {
    if (this.env.SMS_PROVIDER === 'none') return 'NO_PROVIDER'
    const tpl = await this.db.orderSmsTemplate.findUnique({ where: { event } })
    if (!tpl || !tpl.isActive) return 'DISABLED'
    const startOfDay = new Date(`${today()}T00:00:00+03:30`)
    const sentOrQueuedToday = await this.db.orderSmsLog.count({ where: { createdAt: { gte: startOfDay }, status: { in: ['QUEUED', 'SENT'] } } })
    if (sentOrQueuedToday >= maxOrderSmsPerDay(this.env.SMS_DAILY_LIMIT)) {
      this.log.warn({ event, cap: maxOrderSmsPerDay(this.env.SMS_DAILY_LIMIT) }, 'order sms daily budget reached; OTP budget protected')
      return 'BUDGET_FULL'
    }
    const body = renderSmsTemplate(tpl.body, vars)
    const inserted = await this.db.$executeRaw`
      INSERT INTO order_sms_log (order_id, event, status, body, provider)
      VALUES (${orderId}::uuid, ${event}, 'QUEUED', ${body}, ${this.env.SMS_PROVIDER})
      ON CONFLICT (order_id, event) DO NOTHING`
    return inserted > 0 ? 'QUEUED' : 'DUPLICATE'
  }

  /**
   * Process queued order SMS safely. Real sending stays strictly disabled until a real SMS provider
   * adapter is contracted and wired (D-06); with 'none' or 'sandbox' messages are never dispatched externally.
   */
  async flushQueued(limit = 20): Promise<{ processed: number; skipped: number }> {
    if (this.env.SMS_PROVIDER === 'none') return { processed: 0, skipped: 0 }
    const rows = await this.db.orderSmsLog.findMany({ where: { status: 'QUEUED' }, orderBy: { createdAt: 'asc' }, take: limit })
    if (!rows.length) return { processed: 0, skipped: 0 }
    let skipped = 0
    for (const row of rows) {
      // Sandbox never sends real SMS; mark SKIPPED so queue never piles up silently.
      await this.db.orderSmsLog.update({
        where: { id: row.id },
        data: { status: 'SKIPPED', provider: this.env.SMS_PROVIDER, error: 'Real SMS provider not enabled yet' },
      })
      skipped++
    }
    return { processed: rows.length, skipped }
  }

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
