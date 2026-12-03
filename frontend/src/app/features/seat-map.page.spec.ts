import { TestBed } from '@angular/core/testing';
import type { BookingRequest } from '@repo/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { button, seat, settle, setup, text } from '../../testing';
import { SeatMapPage } from './seat-map.page';

const SEATS = '/api/flights/f1/seats';
const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
const inFiveMinutes = () => new Date(Date.now() + 300_000).toISOString();

function render(withFlight = true) {
  history.replaceState(
    withFlight
      ? { flight: { code: 'KT1', origin: 'BOG', destination: 'MDE', price: 1000, currency: 'COP' } }
      : {},
    '',
  );
  const { channel, http } = setup();
  const fixture = TestBed.createComponent(SeatMapPage);
  fixture.componentRef.setInput('id', 'f1');
  fixture.detectChanges();
  const load = async (seats = [seat('2A'), ...letters.map((l) => seat(`1${l}`))]) => {
    await settle();
    http.expectOne(SEATS).flush(seats);
    await settle(fixture);
  };
  const el = (label: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-seat="s${label}"]`,
    )!;
  const click = async (b: HTMLButtonElement) => {
    b.click();
    await settle(fixture);
  };
  return { channel, http, fixture, load, el, click };
}

describe('mapa de asientos', () => {
  afterEach(() => {
    vi.useRealTimers();
    history.replaceState({}, '');
  });

  it('elige varios, paga el total y muestra un boleto por asiento', async () => {
    const { http, fixture, load, el, click } = render();
    await load();
    expect(text(fixture)).toContain('KT1');
    const hold = async (label: string) => {
      await click(el(label));
      http.expectOne(`/api/seats/s${label}/hold`).flush({ heldUntil: inFiveMinutes() });
      await settle(fixture);
    };

    await hold('1A');
    await hold('1B');
    // El segundo se suma: el primero sigue siendo mío y el total crece.
    expect(el('1A').getAttribute('aria-label')).toContain('bloqueado por ti');
    expect(text(fixture)).toContain('Bloqueo temporal activo');
    expect(text(fixture)).toContain('2 × ');
    expect(text(fixture)).toContain('2.000');

    await click(button(fixture, 'Continuar al pago'));
    await click(button(fixture, 'Volver al mapa'));
    await click(button(fixture, 'Continuar al pago'));
    const type = async (index: number, value: string) => {
      const input = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>(
        '.pay-form label.wide input',
      )[index]!;
      await fixture.whenStable();
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    await type(0, ' Ana ');
    // Falta un nombre: no se puede confirmar.
    expect(button(fixture, 'Confirmar reserva').disabled).toBe(true);
    await type(1, 'Beto');
    await click(button(fixture, 'Confirmar reserva'));
    const post = http.expectOne('/api/bookings');
    expect(post.request.body).toEqual({
      passengers: [
        { seatId: 's1A', passengerName: 'Ana' },
        { seatId: 's1B', passengerName: 'Beto' },
      ],
      paymentToken: 'tok_ok',
    });
    expect(post.request.headers.get('Idempotency-Key')).toBeTruthy();
    const booking = (seatLabel: string, code: string, passengerName: string) => ({
      seatId: `s${seatLabel}`,
      seatLabel,
      code,
      passengerName,
    });
    post.flush({
      bookings: [booking('1A', 'ABC123', 'Ana'), booking('1B', 'XYZ789', 'Beto')],
      total: 2000,
      currency: 'COP',
    });
    await load([seat('1A', { status: 'BOOKED' }), seat('1B', { status: 'BOOKED' })]);
    expect(text(fixture)).toContain('ABC123');
    expect(text(fixture)).toContain('XYZ789');
    expect(text(fixture)).toContain('Los asientos quedaron reservados');
    fixture.destroy();
  });

  it('no pasa de 6 y pulsar uno propio lo libera', async () => {
    const { http, fixture, load, el, click } = render();
    const mine = (label: string) =>
      seat(label, { status: 'HELD', heldByMe: true, heldUntil: inFiveMinutes() });
    await load([...letters.map((l) => mine(`1${l}`)), seat('2A')]);
    await click(el('2A'));
    http.expectNone('/api/seats/s2A/hold');
    expect(text(fixture)).toContain('Puedes elegir hasta 6 asientos.');

    await click(el('1A'));
    const release = http.expectOne('/api/seats/s1A/hold');
    expect(release.request.method).toBe('DELETE');
    release.flush(null);
    await load([...letters.slice(1).map((l) => mine(`1${l}`)), seat('1A'), seat('2A')]);
    expect(el('1A').getAttribute('aria-label')).toContain('libre');
    fixture.destroy();
  });

  it('si el pago falla y el bloqueo se perdió, ofrece elegir otro', async () => {
    const { http, fixture, load, click } = render(false);
    await load([seat('1C', { status: 'HELD', heldByMe: true, heldUntil: inFiveMinutes() })]);
    await click(button(fixture, 'Continuar al pago'));
    const component = fixture.componentInstance as unknown as {
      confirm(p: BookingRequest): void;
    };
    const request: BookingRequest = {
      passengers: [{ seatId: 's1C', passengerName: 'Ana' }],
      paymentToken: 'tok_ok',
    };
    component.confirm(request);
    http.expectOne('/api/bookings').flush({ message: 'Venció' }, { status: 409, statusText: 'x' });
    await load([seat('1C', { status: 'HELD' })]);
    expect(text(fixture)).toContain('No se pudo confirmar.');
    await click(button(fixture, 'Revisar mis asientos'));
    expect(text(fixture)).not.toContain('No se pudo confirmar.');
    // Sin asiento propio, confirmar no envía nada.
    component.confirm(request);
    http.expectNone('/api/bookings');
    fixture.destroy();
  });

  it('libera, ignora asientos ocupados y muestra el error del bloqueo', async () => {
    const { http, fixture, load, el, click } = render();
    await load([
      seat('1A', { status: 'HELD', heldByMe: true, heldUntil: inFiveMinutes() }),
      seat('1C', { status: 'BOOKED' }),
      seat('1D'),
      seat('1E', { status: 'HELD' }),
    ]);
    expect(el('1E').getAttribute('aria-label')).toContain('otra persona');
    await click(el('1C'));
    http.expectNone('/api/seats/s1C/hold');

    await click(button(fixture, 'Liberar'));
    http.expectOne('/api/seats/s1A/hold').flush({}, { status: 500, statusText: 'x' });
    await load([seat('1D')]);

    await click(el('1D'));
    http
      .expectOne('/api/seats/s1D/hold')
      .flush({ message: 'Ya lo tomaron' }, { status: 409, statusText: 'x' });
    await load([seat('1D', { status: 'HELD' })]);
    expect(text(fixture)).toContain('Ya lo tomaron');
    fixture.destroy();
  });

  it('refleja los eventos en vivo y los errores de carga', async () => {
    const { channel, http, fixture, load } = render();
    await load([
      seat('1A', { status: 'HELD', heldByMe: true, heldUntil: inFiveMinutes() }),
      seat('1B'),
      seat('1C', { status: 'BOOKED' }),
      seat('1D'),
    ]);
    expect(text(fixture)).toContain('25 % del vuelo ya está reservado');
    expect(text(fixture)).toContain('Quedan 2 de 4 sillas libres');
    const emit = (e: object) => {
      channel.handlers.event(e as never);
      fixture.detectChanges();
      return text(fixture);
    };
    expect(emit({ type: 'SeatHeld', seatId: 's1B', heldUntil: inFiveMinutes() })).toContain(
      'Asiento 1B bloqueado temporalmente.',
    );
    expect(emit({ type: 'SeatReleased', seatId: 's1B' })).toContain('Asiento 1B disponible.');
    expect(emit({ type: 'SeatBooked', seatId: 's1B' })).toContain('Asiento 1B reservado.');
    expect(emit({ type: 'FlightStatusChanged', flightId: 'f1', status: 'DELAYED' })).toContain(
      'El vuelo cambió de estado: DELAYED',
    );
    expect(emit({ type: 'SeatReleased', seatId: 's1A' })).toContain(
      'Tu bloqueo del asiento 1A venció o fue liberado.',
    );
    channel.handlers.state('live');
    channel.handlers.resync();
    await settle();
    http.expectOne(SEATS).flush({ message: 'Sin mapa' }, { status: 500, statusText: 'x' });
    await settle(fixture);
    expect(text(fixture)).toContain('Sin mapa');
    fixture.destroy();
    expect(channel.sub.closed).toBe(true);
  });

  it('al llegar a 0:00 avisa y vuelve a pedir el mapa', async () => {
    vi.useFakeTimers();
    const { fixture, load } = render();
    await load([
      seat('1A', {
        status: 'HELD',
        heldByMe: true,
        heldUntil: new Date(Date.now() + 2000).toISOString(),
      }),
    ]);
    expect(text(fixture)).toContain('0:02');
    vi.advanceTimersByTime(3000);
    fixture.detectChanges();
    await load([seat('1A')]);
    expect(text(fixture)).toContain('Tu bloqueo venció.');
    fixture.destroy();
  });

  it('las flechas mueven el foco entre asientos', async () => {
    const { fixture, load, el } = render();
    await load();
    document.body.appendChild(fixture.nativeElement);
    const press = (key: string) =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    el('1A').focus();
    press('ArrowRight');
    expect(document.activeElement).toBe(el('1B'));
    press('ArrowLeft');
    press('ArrowDown');
    expect(document.activeElement).toBe(el('2A'));
    press('ArrowUp');
    press('x');
    expect(document.activeElement).toBe(el('1A'));
    fixture.destroy();
  });
});
