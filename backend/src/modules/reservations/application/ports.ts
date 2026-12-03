import type { SeatState } from '../domain/seat.js';

export interface SeatRecord extends SeatState {
  id: string;
  flightId: string;
  label: string;
}

export interface SeatRepository {
  findById(id: string): Promise<SeatRecord | null>;
  listByFlight(flightId: string): Promise<SeatRecord[]>;
  /** Una sola sentencia condicional: true solo para quien gana. */
  /** `holder` null: retención de administración, sin pasajero (nadie puede confirmarla). */
  tryHold(seatId: string, holder: string | null, until: Date, now: Date): Promise<boolean>;
  /** `holder` null: el bloqueo de quien sea (solo administración). */
  release(seatId: string, holder: string | null): Promise<boolean>;
  /** Una compra es de un solo vuelo: libera lo que el pasajero tenga en otros. */
  releaseOtherFlights(
    userId: string,
    flightId: string,
  ): Promise<{ id: string; flightId: string }[]>;
  /**
   * Bloqueos vigentes del pasajero. Toma un candado suyo hasta el fin de la transacción: dos
   * solicitudes a la vez no pueden contar lo mismo y pasarse del tope.
   */
  countHolds(userId: string, now: Date): Promise<number>;
  /** Venta manual: cualquier asiento no vendido pasa a BOOKED, sin reserva. */
  sell(seatId: string): Promise<boolean>;
  /** Solo deshace una venta manual: nunca un asiento que tenga reserva. */
  unsell(seatId: string): Promise<boolean>;
  /** Solo si el bloqueo es propio y sigue vigente. */
  tryBook(seatId: string, userId: string, now: Date): Promise<boolean>;
}
export const SEAT_REPOSITORY = Symbol('SEAT_REPOSITORY');

export interface BookingRecord {
  id: string;
  code: string;
  flightId: string;
  seatId: string;
  userId: string;
  idempotencyKey: string;
  passengerName: string;
  paymentRef: string;
  amount: number;
  currency: string;
  createdAt: Date;
}
export interface BookingRepository {
  insert(booking: BookingRecord): Promise<void>;
}
export const BOOKING_REPOSITORY = Symbol('BOOKING_REPOSITORY');

/** Lo que reservas necesita saber de un vuelo, sin conocer el módulo flights. */
export interface FlightGate {
  /** Bloqueo compartido sobre el vuelo hasta que termine la transacción. */
  lockForSale(
    flightId: string,
  ): Promise<{ sellable: boolean; price: number; currency: string } | null>;
}
export const FLIGHT_GATE = Symbol('FLIGHT_GATE');

/** Strategy: el pago ficticio se cambia por uno real sin tocar el caso de uso. */
export interface PaymentGateway {
  charge(p: {
    token: string;
    amount: number;
    currency: string;
  }): Promise<{ reference: string } | null>;
}
export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export interface RandomBytes {
  (size: number): Uint8Array;
}
