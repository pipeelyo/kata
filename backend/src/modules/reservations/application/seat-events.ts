import { newEvent } from '../../../shared-kernel/index.js';

export const seatEvent = (
  type: 'SeatHeld' | 'SeatReleased' | 'SeatBooked',
  p: { seatId: string; flightId: string; actorId: string | null; at: Date; heldUntil?: Date },
) =>
  newEvent({
    type,
    aggregateType: 'seat',
    aggregateId: p.seatId,
    actorId: p.actorId,
    occurredAt: p.at,
    before: null,
    // Sin datos del titular: este contenido llega a todos los clientes.
    after: {
      flightId: p.flightId,
      seatId: p.seatId,
      ...(p.heldUntil && { heldUntil: p.heldUntil.toISOString() }),
    },
  });
