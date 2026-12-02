import type { FlightStatus } from '../domain/flight.js';

export interface FlightView {
  id: string;
  code: string;
  origin: string;
  destination: string;
  departsAt: Date;
  arrivesAt: Date;
  status: FlightStatus;
  price: number;
  currency: string;
}
export interface FlightSearch {
  origin: string;
  destination: string;
  /** Día en formato YYYY-MM-DD (UTC). */
  date: string;
}
export interface FlightRepository {
  search(filter: FlightSearch): Promise<FlightView[]>;
  /** FOR SHARE: muchas reservas a la vez, pero el vuelo no puede cambiar de estado mientras tanto. */
  lockForShare(
    id: string,
  ): Promise<{ status: FlightStatus; price: number; currency: string } | null>;
  /** FOR UPDATE: espera a las confirmaciones en curso y frena las nuevas. */
  lockForUpdate(id: string): Promise<{ status: FlightStatus } | null>;
  setStatus(id: string, status: FlightStatus): Promise<void>;
}
export const FLIGHT_REPOSITORY = Symbol('FLIGHT_REPOSITORY');
