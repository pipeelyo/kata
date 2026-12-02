import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { TransactionHost } from '../../../platform/database/transaction-host.js';
import type { AuditEvent, AuditEventId } from '../domain/audit-event.js';
import type {
  AuditEventPage,
  AuditEventRepository,
  AuditEventFilter,
} from '../application/ports.js';

const asJson = (v: Record<string, unknown> | null) =>
  v === null ? undefined : (v as Prisma.InputJsonValue);

@Injectable()
export class PrismaAuditEventRepository implements AuditEventRepository {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  async append(e: AuditEvent): Promise<void> {
    await this.tx.client.auditEvent.create({
      data: {
        id: e.id,
        actorId: e.actorId,
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId,
        occurredAt: e.occurredAt,
        before: asJson(e.before),
        after: asJson(e.after),
        requestId: e.requestId,
      },
    });
  }

  async search(p: {
    filter: AuditEventFilter;
    limit: number;
    after?: string;
  }): Promise<AuditEventPage> {
    const f = p.filter;
    // Más recientes primero. El id es UUIDv7 (ordenable por tiempo), sirve de cursor.
    const rows = await this.tx.client.auditEvent.findMany({
      where: {
        entityType: f.entityType,
        entityId: f.entityId,
        actorId: f.actorId,
        occurredAt: f.from || f.to ? { gte: f.from, lte: f.to } : undefined,
        id: p.after ? { lt: p.after } : undefined,
      },
      orderBy: { id: 'desc' },
      take: p.limit + 1,
    });
    const items = rows.slice(0, p.limit).map((r): AuditEvent => ({
      id: r.id as AuditEventId,
      actorId: r.actorId,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      occurredAt: r.occurredAt,
      before: (r.before as Record<string, unknown> | null) ?? null,
      after: (r.after as Record<string, unknown> | null) ?? null,
      requestId: r.requestId,
    }));
    return { items, nextCursor: rows.length > p.limit ? (items.at(-1)?.id ?? null) : null };
  }
}
