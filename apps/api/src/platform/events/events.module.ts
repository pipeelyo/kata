import { Global, Module } from '@nestjs/common';
import {
  CLOCK,
  DOMAIN_EVENT_PUBLISHER,
  type DomainEvent,
  type DomainEventPublisher,
  systemClock,
} from '../../shared-kernel/index.js';

/** PROVISIONAL (etapa 5): descarta los eventos. La etapa 6 lo reemplaza por el outbox. */
class DiscardingEventPublisher implements DomainEventPublisher {
  async publish(_events: DomainEvent[]): Promise<void> {}
}

@Global()
@Module({
  providers: [
    { provide: CLOCK, useValue: systemClock },
    { provide: DOMAIN_EVENT_PUBLISHER, useClass: DiscardingEventPublisher },
  ],
  exports: [CLOCK, DOMAIN_EVENT_PUBLISHER],
})
export class EventsModule {}
