import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { DomainEvent, DomainEventPublisher } from '../../shared-kernel/index.js';
import { TransactionHost } from '../database/transaction-host.js';
import { InTransactionHandlers } from './in-transaction-handlers.js';
import { getRequestContext } from './request-context.js';

/**
 * Publica eventos de dominio de forma transaccional: en la MISMA transacción que el cambio
 * (1) guarda cada evento en platform.outbox_events, para entrega asíncrona, y (2) ejecuta los
 * handlers "en transacción" (auditoría). Exige un UnitOfWork activo para que sea atómico.
 */
@Injectable()
export class OutboxEventPublisher implements DomainEventPublisher {
  constructor(
    @Inject(TransactionHost) private readonly tx: TransactionHost,
    @Inject(InTransactionHandlers) private readonly handlers: InTransactionHandlers,
  ) {}

  async publish(events: DomainEvent[]): Promise<void> {
    if (events.length === 0) return;
    if (!this.tx.store.getStore()) {
      throw new Error(
        'publish() debe llamarse dentro de un UnitOfWork, para que sea atómico con el cambio',
      );
    }
    const requestId = getRequestContext()?.requestId ?? null;

    await this.tx.client.outboxEvent.createMany({
      data: events.map((e) => ({
        id: e.id,
        aggregateType: e.aggregateType,
        aggregateId: e.aggregateId,
        type: e.type,
        payload: { before: e.before, after: e.after } as Prisma.InputJsonValue,
        actorId: e.actorId,
        requestId,
        occurredAt: e.occurredAt,
      })),
    });

    for (const event of events) {
      for (const handler of this.handlers.list) await handler(event, { requestId });
    }
  }
}
