export const FLIGHT_STATUSES = ['SCHEDULED', 'DELAYED', 'CANCELLED', 'SOLD_OUT'] as const;
export type FlightStatus = (typeof FLIGHT_STATUSES)[number];

/** Un vuelo retrasado sigue vendiendo; uno cancelado o agotado, no. */
export const isSellable = (status: FlightStatus): boolean =>
  status === 'SCHEDULED' || status === 'DELAYED';
