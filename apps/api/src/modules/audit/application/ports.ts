import type { AuditEvent } from '../domain/audit-event.js';

export interface AuditEventFilter {
  entityType?: string;
  entityId?: string;
  actorId?: string;
  from?: Date;
  to?: Date;
}

export interface AuditEventPage {
  items: AuditEvent[];
  nextCursor: string | null;
}

/** Solo agregar y leer: no existe update ni delete (la BD tampoco lo permite). */
export interface AuditEventRepository {
  append(event: AuditEvent): Promise<void>;
  search(params: {
    filter: AuditEventFilter;
    limit: number;
    after?: string;
  }): Promise<AuditEventPage>;
}
export const AUDIT_EVENT_REPOSITORY = Symbol('AUDIT_EVENT_REPOSITORY');
