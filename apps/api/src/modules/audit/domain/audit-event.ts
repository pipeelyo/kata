import { err, ok, type Id, type Result, ValidationError } from '../../../shared-kernel/index.js';

export type AuditEventId = Id<'AuditEvent'>;

/** Registro inmutable de "quién hizo qué, cuándo, y cómo quedó". No tiene métodos que lo cambien. */
export interface AuditEvent {
  readonly id: AuditEventId;
  readonly actorId: string | null;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly occurredAt: Date;
  readonly before: Record<string, unknown> | null;
  readonly after: Record<string, unknown> | null;
  readonly requestId: string | null;
}

export function createAuditEvent(input: AuditEvent): Result<AuditEvent, ValidationError> {
  if (!input.action.trim() || !input.entityType.trim() || !input.entityId.trim()) {
    return err(
      new ValidationError('Un evento de auditoría necesita action, entityType y entityId'),
    );
  }
  return ok(input);
}
