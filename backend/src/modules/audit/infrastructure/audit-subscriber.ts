import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { InTransactionHandlers } from '../../../platform/events/in-transaction-handlers.js';
import { AUDIT_USE_CASES, type AuditUseCases } from '../audit.tokens.js';

/**
 * Registra TODO evento de dominio en audit.events, dentro de la transacción del cambio.
 * Si falla, se lanza: la transacción entera se revierte (nunca un cambio sin su auditoría).
 */
@Injectable()
export class AuditSubscriber implements OnModuleInit {
  constructor(
    @Inject(InTransactionHandlers) private readonly handlers: InTransactionHandlers,
    @Inject(AUDIT_USE_CASES) private readonly audit: AuditUseCases,
  ) {}

  onModuleInit(): void {
    this.handlers.add(async (event, ctx) => {
      const result = await this.audit.record.execute({ ...event, requestId: ctx.requestId });
      if (!result.ok) throw new Error(`Auditoría rechazada: ${result.error.message}`);
    });
  }
}
