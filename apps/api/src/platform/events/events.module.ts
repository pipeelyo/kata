import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { CLOCK, DOMAIN_EVENT_PUBLISHER, systemClock } from '../../shared-kernel/index.js';
import { EVENT_BUS, InMemoryEventBus } from './event-bus.js';
import { InTransactionHandlers } from './in-transaction-handlers.js';
import { OutboxEventPublisher } from './outbox-event-publisher.js';
import { OutboxPoller } from './outbox-poller.js';
import { RequestContextInterceptor } from './request-context.js';

@Global()
@Module({
  providers: [
    { provide: CLOCK, useValue: systemClock },
    { provide: EVENT_BUS, useClass: InMemoryEventBus },
    InTransactionHandlers,
    OutboxPoller,
    { provide: DOMAIN_EVENT_PUBLISHER, useClass: OutboxEventPublisher },
    { provide: APP_INTERCEPTOR, useClass: RequestContextInterceptor },
  ],
  exports: [CLOCK, EVENT_BUS, InTransactionHandlers, DOMAIN_EVENT_PUBLISHER],
})
export class EventsModule {}
