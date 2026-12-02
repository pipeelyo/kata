import type { Seat } from '@repo/contracts';
import { describe, expect, it } from 'vitest';
import { applySeatEvent } from './apply-event';

const seat: Seat = { id: 's1', label: '1A', status: 'AVAILABLE', heldByMe: false, heldUntil: null };
const held = { type: 'SeatHeld', flightId: 'f', seatId: 's1', heldUntil: 'x' } as const;

describe('applySeatEvent', () => {
  it('bloquea, reserva y libera', () => {
    expect(applySeatEvent([seat], held)[0]).toMatchObject({ status: 'HELD', heldByMe: false });
    const booked = applySeatEvent([seat], { type: 'SeatBooked', flightId: 'f', seatId: 's1' });
    expect(booked[0]?.status).toBe('BOOKED');
    const free = applySeatEvent(booked, { type: 'SeatReleased', flightId: 'f', seatId: 's1' });
    expect(free[0]?.status).toBe('AVAILABLE');
  });

  it('al cambiar de asiento, el aviso de liberación me quita el anterior', () => {
    const mine: Seat = { ...seat, status: 'HELD', heldByMe: true, heldUntil: 'x' };
    const after = applySeatEvent([mine], { type: 'SeatReleased', flightId: 'f', seatId: 's1' });
    expect(after[0]).toMatchObject({ status: 'AVAILABLE', heldByMe: false });
  });

  it('el eco de mi propio bloqueo no me lo quita', () => {
    const mine: Seat = { ...seat, status: 'HELD', heldByMe: true, heldUntil: 'x' };
    expect(applySeatEvent([mine], held)[0]?.heldByMe).toBe(true);
  });
});
