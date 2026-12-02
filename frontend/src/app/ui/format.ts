import type { FlightStatus, Seat } from '@repo/contracts';

export const STATUS: Record<FlightStatus, { label: string; icon: string }> = {
  SCHEDULED: { label: 'Programado', icon: '✓' },
  DELAYED: { label: 'Retrasado', icon: '⏱' },
  CANCELLED: { label: 'Cancelado', icon: '✕' },
  SOLD_OUT: { label: 'Agotado', icon: '⊘' },
};

export const CITY: Record<string, string> = {
  BOG: 'Bogotá',
  MDE: 'Medellín',
  CTG: 'Cartagena',
  CLO: 'Cali',
  BAQ: 'Barranquilla',
  PSO: 'Pasto',
};

export const money = (amount: number, currency: string): string =>
  `$ ${amount.toLocaleString('es-CO', { maximumFractionDigits: 0 })} ${currency}`;

export const duration = (from: string, to: string): string => {
  const minutes = Math.round((Date.parse(to) - Date.parse(from)) / 60_000);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
};

export const position = (label: string): string => {
  const letter = label.slice(-1);
  return 'AF'.includes(letter) ? 'Ventana' : 'BE'.includes(letter) ? 'Centro' : 'Pasillo';
};

export const seatRows = (seats: Seat[]): { number: number; seats: Seat[] }[] => {
  const rows = new Map<string, Seat[]>();
  for (const seat of seats) {
    const number = seat.label.slice(0, -1);
    rows.set(number, [...(rows.get(number) ?? []), seat]);
  }
  return [...rows]
    .map(([number, list]) => ({
      number: Number(number),
      seats: list.sort((a, b) => a.label.localeCompare(b.label)),
    }))
    .sort((a, b) => a.number - b.number);
};
