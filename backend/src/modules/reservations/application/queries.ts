import type { Clock } from '../../../shared-kernel/index.js';
import { effectiveStatus } from '../domain/seat.js';
import type { SeatRepository } from './ports.js';

export class GetSeatMap {
  constructor(
    private readonly seats: SeatRepository,
    private readonly clock: Clock,
  ) {}

  async execute(flightId: string, userId: string) {
    const now = this.clock.now();
    return (await this.seats.listByFlight(flightId)).map((s) => {
      const status = effectiveStatus(s, now);
      const mine = status === 'HELD' && s.heldBy === userId;
      return {
        id: s.id,
        label: s.label,
        status,
        heldByMe: mine,
        heldUntil: status === 'HELD' ? s.heldUntil!.toISOString() : null,
      };
    });
  }
}

export class GetOccupancy {
  constructor(
    private readonly seats: SeatRepository,
    private readonly clock: Clock,
  ) {}

  async execute(flightId: string) {
    const now = this.clock.now();
    const counts = { AVAILABLE: 0, HELD: 0, BOOKED: 0 };
    for (const s of await this.seats.listByFlight(flightId)) counts[effectiveStatus(s, now)]++;
    return { flightId, available: counts.AVAILABLE, held: counts.HELD, booked: counts.BOOKED };
  }
}
