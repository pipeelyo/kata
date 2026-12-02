import type { RecordAuditEvent } from './application/commands/record-audit-event.js';
import type { SearchAuditEvents } from './application/queries/search-audit-events.js';

export interface AuditUseCases {
  record: RecordAuditEvent;
  search: SearchAuditEvents;
}
export const AUDIT_USE_CASES = Symbol('AUDIT_USE_CASES');
