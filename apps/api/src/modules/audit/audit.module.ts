import { Module } from '@nestjs/common';
import { RecordAuditEvent } from './application/commands/record-audit-event.js';
import { AUDIT_EVENT_REPOSITORY, type AuditEventRepository } from './application/ports.js';
import { SearchAuditEvents } from './application/queries/search-audit-events.js';
import { AUDIT_USE_CASES, type AuditUseCases } from './audit.tokens.js';
import { PrismaAuditEventRepository } from './infrastructure/prisma-audit-event.repository.js';
import { AuditSubscriber } from './infrastructure/audit-subscriber.js';
import { AuditController } from './interface/audit.controller.js';

@Module({
  controllers: [AuditController],
  providers: [
    AuditSubscriber,
    { provide: AUDIT_EVENT_REPOSITORY, useClass: PrismaAuditEventRepository },
    {
      provide: AUDIT_USE_CASES,
      inject: [AUDIT_EVENT_REPOSITORY],
      useFactory: (repo: AuditEventRepository): AuditUseCases => ({
        record: new RecordAuditEvent(repo),
        search: new SearchAuditEvents(repo),
      }),
    },
  ],
  exports: [AUDIT_USE_CASES],
})
export class AuditModule {}
