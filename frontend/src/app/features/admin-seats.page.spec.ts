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
    type Seats = ReturnType<typeof seat>[];
    const load = async (seats: Seats) => {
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
    // En el mapa: se pulsa la silla y se elige la acción según su estado.
    const act = async (action: string, method: string, path: string, after: Seats) => {
      button(fixture, action).click();
      const req = http.expectOne(`/api/seats/s1B/${path}`);
      expect(req.request.method).toBe(method);
      req.flush(null);
      await load(after);
    };
    press('1B');
    fixture.detectChanges();
    await act('Marcar esperando pago', 'POST', 'admin-hold', [
      seat('1B', { status: 'HELD', heldUntil }),
    ]);
    expect(text(fixture)).toContain('Asiento 1B esperando pago.');
    await act('Marcar vendida', 'POST', 'admin-sale', [seat('1B', { status: 'BOOKED' })]);
    expect(text(fixture)).toContain('Asiento 1B vendido.');
    await act('Desbloquear', 'DELETE', 'admin-sale', [seat('1B')]);
    expect(text(fixture)).toContain('Asiento 1B desbloqueado.');

    channel.handlers.resync();
    await settle();
    http.expectOne(SEATS).flush({ message: 'Sin mapa' }, { status: 500, statusText: 'x' });
    await settle(fixture);
    expect(text(fixture)).toContain('Sin mapa');
    fixture.destroy();
    expect(channel.sub.closed).toBe(true);
  });
});
