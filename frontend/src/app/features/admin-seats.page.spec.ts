import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { button, seat, settle, setup, text } from '../../testing';
import { AdminSeatsPage } from './admin-seats.page';

const SEATS = '/api/flights/f1/seats';

describe('sillas del vuelo (administración)', () => {
  afterEach(() => history.replaceState({}, ''));

  it('señala las que esperan pago, las libera y refleja eventos y errores', async () => {
    history.replaceState({ flight: { code: 'KT1', origin: 'BOG', destination: 'MDE' } }, '');
    const { channel, http } = setup();
    const fixture = TestBed.createComponent(AdminSeatsPage);
    fixture.componentRef.setInput('id', 'f1');
    fixture.detectChanges();
    const load = async (seats: ReturnType<typeof seat>[]) => {
      await settle();
      http.expectOne(SEATS).flush(seats);
      await settle(fixture);
    };
    const heldUntil = '2031-01-01T10:00:00Z';
    await load([
      seat('1A', { status: 'HELD', heldUntil }),
      seat('1B'),
      seat('1C', { status: 'BOOKED' }),
    ]);
    expect(text(fixture)).toContain('KT1');
    expect(text(fixture)).toContain('1 libres · 1 esperando pago · 1 vendidas');

    button(fixture, 'Liberar 1A').click();
    const release = http.expectOne('/api/seats/s1A/admin-hold');
    expect(release.request.method).toBe('DELETE');
    release.flush(null);
    await load([seat('1A'), seat('1B'), seat('1C', { status: 'BOOKED' })]);
    expect(text(fixture)).toContain('Asiento 1A liberado.');
    expect(text(fixture)).toContain('Ninguna silla está esperando pago.');

    channel.handlers.state('live');
    channel.handlers.event({ type: 'SeatHeld', flightId: 'f1', seatId: 's1B', heldUntil });
    fixture.detectChanges();
    button(fixture, 'Liberar 1B').click();
    http
      .expectOne('/api/seats/s1B/admin-hold')
      .flush({ message: 'El asiento no está bloqueado' }, { status: 409, statusText: 'x' });
    await load([seat('1B')]);
    expect(text(fixture)).toContain('El asiento no está bloqueado');

    const press = (label: string) =>
      (fixture.nativeElement as HTMLElement)
        .querySelector<HTMLButtonElement>(`[aria-label^="Asiento ${label},"]`)!
        .click();
    // En el mapa: una libre queda esperando pago, y al pulsarla otra vez se libera.
    press('1B');
    const hold = http.expectOne('/api/seats/s1B/admin-hold');
    expect(hold.request.method).toBe('POST');
    hold.flush({});
    await load([seat('1B', { status: 'HELD', heldUntil }), seat('1C', { status: 'BOOKED' })]);
    expect(text(fixture)).toContain('Asiento 1B esperando pago.');
    press('1C');
    http.expectNone('/api/seats/s1C/admin-hold');
    press('1B');
    const free = http.expectOne('/api/seats/s1B/admin-hold');
    expect(free.request.method).toBe('DELETE');
    free.flush(null);
    await load([seat('1B')]);

    channel.handlers.resync();
    await settle();
    http.expectOne(SEATS).flush({ message: 'Sin mapa' }, { status: 500, statusText: 'x' });
    await settle(fixture);
    expect(text(fixture)).toContain('Sin mapa');
    fixture.destroy();
    expect(channel.sub.closed).toBe(true);
  });
});
