import {
  type Clock,
  type DomainEventPublisher,
  err,
  newEvent,
  NotFoundError,
  ok,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import type { FlightStatus } from '../domain/flight.js';
import type { FlightRepository, FlightSearch } from './ports.js';

export class SearchFlights {
  constructor(private readonly flights: FlightRepository) {}
  execute(filter: FlightSearch) {
    return this.flights.search(filter);
  }
}

export class ChangeFlightStatus {
  constructor(
    private readonly flights: FlightRepository,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  execute(cmd: { flightId: string; status: FlightStatus; actorId: string }) {
    return this.uow.run(async () => {
      const current = await this.flights.lockForUpdate(cmd.flightId);
      if (!current) return err(new NotFoundError('Vuelo no encontrado'));
      if (current.status !== cmd.status) {
        await this.flights.setStatus(cmd.flightId, cmd.status);
        await this.events.publish([
          newEvent({
            type: 'FlightStatusChanged',
            aggregateType: 'flight',
            aggregateId: cmd.flightId,
            actorId: cmd.actorId,
            occurredAt: this.clock.now(),
            before: { status: current.status },
            after: { flightId: cmd.flightId, status: cmd.status },
          }),
        ]);
      }
      return ok({ id: cmd.flightId, status: cmd.status });
    });
  }
}
