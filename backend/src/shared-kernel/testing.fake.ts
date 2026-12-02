import type { Clock, DomainEvent, DomainEventPublisher, Result, UnitOfWork } from './index.js';

export const fixedClock = (iso = '2026-01-01T00:00:00.000Z'): Clock => ({
  now: () => new Date(iso),
});

export class CollectingPublisher implements DomainEventPublisher {
  events: DomainEvent[] = [];
  async publish(events: DomainEvent[]): Promise<void> {
    this.events.push(...events);
  }
}

/** UoW falso: ejecuta y cuenta; no hace rollback real (los fakes en memoria no lo necesitan). */
export class FakeUnitOfWork implements UnitOfWork {
  runs = 0;
  async run<T, E>(work: () => Promise<Result<T, E>>): Promise<Result<T, E>> {
    this.runs++;
    return work();
  }
}
