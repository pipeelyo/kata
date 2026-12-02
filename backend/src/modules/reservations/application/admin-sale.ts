import {
  type Clock,
  ConflictError,
  type DomainEventPublisher,
  err,
  NotFoundError,
  ok,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import type { FlightGate, SeatRepository } from './ports.js';
import { seatEvent } from './seat-events.js';

/** Venta manual del administrador: sin pasajero ni reserva, y por eso reversible. */
export class AdminSale {
  constructor(
    private readonly seats: SeatRepository,
    private readonly flights: FlightGate,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  execute(cmd: { seatId: string; userId: string; sold: boolean }) {
    return this.uow.run(async () => {
      const seat = await this.seats.findById(cmd.seatId);
      if (!seat) return err(new NotFoundError('Asiento no encontrado'));
      if (cmd.sold) {
        const flight = await this.flights.lockForSale(seat.flightId);
        if (!flight?.sellable) return err(new ConflictError('El vuelo no está a la venta'));
        if (!(await this.seats.sell(seat.id))) {
          return err(new ConflictError('El asiento ya está vendido'));
        }
      } else if (!(await this.seats.unsell(seat.id))) {
        return err(
          new ConflictError(
            'Solo se desbloquea una venta marcada por administración: la compra de un pasajero es permanente',
          ),
        );
      }
      await this.events.publish([
        seatEvent(cmd.sold ? 'SeatBooked' : 'SeatReleased', {
          seatId: seat.id,
          flightId: seat.flightId,
          actorId: cmd.userId,
          at: this.clock.now(),
        }),
      ]);
      return ok(null);
    });
  }
}
