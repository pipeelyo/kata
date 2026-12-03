// Contratos REST y SSE del sistema de reservas.
export type FlightStatus = 'SCHEDULED' | 'DELAYED' | 'CANCELLED' | 'SOLD_OUT';
export interface FlightSummary {
  id: string;
  code: string;
  origin: string;
  destination: string;
  departsAt: string;
  arrivesAt: string;
  status: FlightStatus;
  price: number;
  currency: string;
}

/** Estado efectivo para el cliente: un bloqueo vencido se ve como AVAILABLE. */
export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED';
export interface Seat {
  id: string;
  label: string;
  status: SeatStatus;
  heldByMe: boolean;
  heldUntil: string | null;
}
export interface Hold {
  seatId: string;
  flightId: string;
  heldUntil: string;
}
export interface Occupancy {
  flightId: string;
  available: number;
  held: number;
  booked: number;
}

export type PaymentToken = 'tok_ok' | 'tok_declined';
/** Entre 1 y 6 asientos del mismo vuelo en un solo pago. */
export interface BookingRequest {
  passengers: { seatId: string; passengerName: string }[];
  paymentToken: PaymentToken;
}
export interface Booking {
  id: string;
  code: string;
  flightId: string;
  seatId: string;
  seatLabel: string;
  passengerName: string;
  amount: number;
  currency: string;
  createdAt: string;
}
export interface Purchase {
  bookings: Booking[];
  total: number;
  currency: string;
}

/** Mensajes del canal GET /events/stream. No llevan datos del titular del bloqueo. */
export type FlightEvent =
  | { type: 'SeatHeld'; flightId: string; seatId: string; heldUntil: string }
  | { type: 'SeatReleased'; flightId: string; seatId: string }
  | { type: 'SeatBooked'; flightId: string; seatId: string }
  | { type: 'FlightStatusChanged'; flightId: string; status: FlightStatus };
