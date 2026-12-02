import { Controller, Get, Inject, Query } from '@nestjs/common';
import { Roles } from '../../../platform/auth/roles.decorator.js';
import type { SearchAuditEvents } from '../application/queries/search-audit-events.js';
import { AUDIT_USE_CASES, type AuditUseCases } from '../audit.tokens.js';
import { SearchAuditQuery } from './audit.dto.js';

@Controller('audit/events')
export class AuditController {
  private readonly search: SearchAuditEvents;

  constructor(@Inject(AUDIT_USE_CASES) uc: AuditUseCases) {
    this.search = uc.search;
  }

  @Roles('ADMIN')
  @Get()
  list(@Query() q: SearchAuditQuery) {
    const { limit, after, ...filter } = q;
    return this.search.execute({ filter, limit, after });
  }
}
