import {
  type DomainError,
  type DomainEvent,
  type Result,
  ok,
} from '../../../../shared-kernel/index.js';
import { type AuditEventId, createAuditEvent } from '../../domain/audit-event.js';
import type { AuditEventRepository } from '../ports.js';

/**
 * Convierte un evento de dominio en un registro de auditoría. Debe ejecutarse dentro de la misma
 * transacción que el cambio (lo orquesta el outbox, etapa 6).
 */
export class RecordAuditEvent {
  constructor(private readonly repo: AuditEventRepository) {}

  async execute(
    event: DomainEvent & { requestId?: string | null },
  ): Promise<Result<void, DomainError>> {
    const audit = createAuditEvent({
      id: event.id as AuditEventId,
      actorId: event.actorId,
      action: event.type,
      entityType: event.aggregateType,
      entityId: event.aggregateId,
      occurredAt: event.occurredAt,
      before: event.before,
      after: event.after,
      requestId: event.requestId ?? null,
    });
    if (!audit.ok) return audit;
    await this.repo.append(audit.value);
    return ok(undefined);
  }
}
