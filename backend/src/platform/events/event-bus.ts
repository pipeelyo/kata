import { Injectable } from '@nestjs/common';
import type { DomainEvent } from '../../shared-kernel/index.js';

export type EventHandler = (event: DomainEvent) => Promise<void>;

/**
 * Bus de eventos (entrega asíncrona, al menos una vez). Hoy en memoria; para pasar a Pub/Sub u otro
 * basta otra implementación de esta interfaz. Los handlers deben ser idempotentes: ante un fallo
 * el outbox reintenta el evento completo.
 */
export interface EventBus {
  publish(event: DomainEvent): Promise<void>;
  /** `type` exacto, o '*' para todos. */
  subscribe(type: string, handler: EventHandler): void;
}
export const EVENT_BUS = Symbol('EVENT_BUS');

@Injectable()
export class InMemoryEventBus implements EventBus {
  private readonly handlers = new Map<string, EventHandler[]>();

  subscribe(type: string, handler: EventHandler): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }

  async publish(event: DomainEvent): Promise<void> {
    const targets = [...(this.handlers.get(event.type) ?? []), ...(this.handlers.get('*') ?? [])];
    const results = await Promise.allSettled(targets.map((h) => h(event)));
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failures.length) {
      throw new AggregateError(
        failures.map((f) => f.reason),
        `${failures.length} handler(s) fallaron`,
      );
    }
  }
}
