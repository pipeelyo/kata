import type { FlightEvent, FlightSummary, Seat } from '@repo/contracts';

/** Reducers puros: cada evento produce el nuevo estado. Aplicar dos veces el mismo no cambia nada. */
export function applySeatEvent(seats: Seat[], e: FlightEvent): Seat[] {
  if (e.type === 'FlightStatusChanged') return seats;
  return seats.map((s) => {
    if (s.id !== e.seatId) return s;
    if (e.type === 'SeatHeld') {
      return {
        ...s,
        status: 'HELD',
        heldUntil: e.heldUntil,
        heldByMe: s.status === 'HELD' && s.heldByMe,
      };
    }
    return {
      ...s,
      status: e.type === 'SeatBooked' ? 'BOOKED' : 'AVAILABLE',
      heldUntil: null,
      heldByMe: false,
    };
  });
}

export const applyFlightEvent = (flights: FlightSummary[], e: FlightEvent): FlightSummary[] =>
  e.type === 'FlightStatusChanged'
    ? flights.map((f) => (f.id === e.flightId ? { ...f, status: e.status } : f))
    : flights;
