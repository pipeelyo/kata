import {
  type Clock,
  ConflictError,
  type DomainEventPublisher,
  err,
  NotFoundError,
  ok,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import type { SeatRepository } from './ports.js';
import { seatEvent } from './seat-events.js';

export class ReleaseSeat {
  constructor(
    private readonly seats: SeatRepository,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  execute(cmd: { seatId: string; userId: string }) {
    return this.uow.run(async () => {
      const seat = await this.seats.findById(cmd.seatId);
      if (!seat) return err(new NotFoundError('Asiento no encontrado'));
      if (!(await this.seats.release(seat.id, cmd.userId))) {
        return err(new ConflictError('No tienes un bloqueo sobre este asiento'));
      }
      await this.events.publish([
        seatEvent('SeatReleased', {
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
