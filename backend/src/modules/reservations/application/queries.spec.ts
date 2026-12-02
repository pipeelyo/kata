import { describe, expect, it } from 'vitest';
import type { SeatRecord, SeatRepository } from './ports.js';
import { GetOccupancy } from './queries.js';

const now = new Date('2026-12-02T12:00:00Z');
const seat = (status: SeatRecord['status'], heldUntil: Date | null = null): SeatRecord => ({
  id: crypto.randomUUID(),
  flightId: 'f',
  label: '1A',
  status,
  heldBy: heldUntil && 'u',
  heldUntil,
});

describe('GetOccupancy', () => {
  it('los tres conteos suman el total y un bloqueo vencido cuenta como disponible', async () => {
    const seats = [
      seat('AVAILABLE'),
      seat('HELD', new Date(now.getTime() + 1000)),
      seat('HELD', new Date(now.getTime() - 1000)),
      seat('BOOKED'),
    ];
    const repo = { listByFlight: async () => seats } as unknown as SeatRepository;
    const counts = await new GetOccupancy(repo, { now: () => now }).execute('f');
    expect(counts).toEqual({ flightId: 'f', available: 2, held: 1, booked: 1 });
  });
});
