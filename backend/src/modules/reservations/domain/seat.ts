export const HOLD_TTL_MS = 5 * 60 * 1000;
export const MAX_SEATS_PER_PURCHASE = 6;

export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED';

export interface SeatState {
  status: SeatStatus;
  heldBy: string | null;
  heldUntil: Date | null;
}

/**
 * Patrón State: qué estado tiene "de verdad" un asiento ahora. Un bloqueo vencido cuenta como libre
 * aunque el job todavía no lo haya limpiado. Las transiciones se hacen cumplir en una sola sentencia
 * SQL (ver el repositorio): disponible|vencido → bloqueado → reservado, o bloqueado → disponible.
 */
export const effectiveStatus = (seat: SeatState, now: Date): SeatStatus =>
  seat.status === 'HELD' && (!seat.heldUntil || seat.heldUntil <= now) ? 'AVAILABLE' : seat.status;
