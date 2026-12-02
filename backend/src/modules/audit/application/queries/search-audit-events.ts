import type { AuditEventFilter, AuditEventPage, AuditEventRepository } from '../ports.js';

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

export class SearchAuditEvents {
  constructor(private readonly repo: AuditEventRepository) {}

  execute(input: {
    filter: AuditEventFilter;
    limit?: number;
    after?: string;
  }): Promise<AuditEventPage> {
    const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
    return this.repo.search({ filter: input.filter, limit, after: input.after });
  }
}
