import {
  type Clock,
  ConflictError,
  type DomainEventPublisher,
  err,
  NotFoundError,
  ok,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import { HOLD_TTL_MS, MAX_SEATS_PER_PURCHASE } from '../domain/seat.js';
import type { FlightGate, SeatRepository } from './ports.js';
import { seatEvent } from './seat-events.js';

export class HoldSeat {
  constructor(
    private readonly seats: SeatRepository,
    private readonly flights: FlightGate,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  /** `forAdmin`: el asiento queda esperando pago sin pasajero; el actor es el administrador. */
  execute(cmd: { seatId: string; userId: string; forAdmin?: boolean }) {
    return this.uow.run(async () => {
      const seat = await this.seats.findById(cmd.seatId);
      if (!seat) return err(new NotFoundError('Asiento no encontrado'));
      const flight = await this.flights.lockForSale(seat.flightId);
      if (!flight?.sellable) return err(new ConflictError('El vuelo no está a la venta'));

      const now = this.clock.now();
      const until = new Date(now.getTime() + HOLD_TTL_MS);
      // Si el nuevo no se consigue, el error revierte la transacción y conserva los anteriores.
      const released = cmd.forAdmin
        ? []
        : await this.seats.releaseOtherFlights(cmd.userId, seat.flightId);
      if (
        !cmd.forAdmin &&
        (await this.seats.countHolds(cmd.userId, now)) >= MAX_SEATS_PER_PURCHASE
      ) {
        return err(new ConflictError(`Puedes elegir hasta ${MAX_SEATS_PER_PURCHASE} asientos`));
      }
      const holder = cmd.forAdmin ? null : cmd.userId;
      if (!(await this.seats.tryHold(seat.id, holder, until, now))) {
        return err(new ConflictError('El asiento ya está bloqueado o reservado'));
      }
      await this.events.publish([
        ...released.map((s) =>
          seatEvent('SeatReleased', {
            seatId: s.id,
            flightId: s.flightId,
            actorId: cmd.userId,
            at: now,
          }),
        ),
        seatEvent('SeatHeld', {
          seatId: seat.id,
          flightId: seat.flightId,
          actorId: cmd.userId,
          at: now,
          heldUntil: until,
        }),
      ]);
      return ok({ seatId: seat.id, flightId: seat.flightId, heldUntil: until.toISOString() });
    });
  }
}
