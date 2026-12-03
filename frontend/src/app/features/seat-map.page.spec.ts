import { TestBed } from '@angular/core/testing';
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

  it('elige, paga y muestra el boleto', async () => {
    const { http, fixture, load, el, click } = render();
    await load();
    expect(text(fixture)).toContain('KT1');

    await click(el('1A'));
    http.expectOne('/api/seats/s1A/hold').flush({ heldUntil: inFiveMinutes() });
    await settle(fixture);
    expect(text(fixture)).toContain('Bloqueo temporal activo');
    expect(text(fixture)).toContain('Ventana');

    // Elegir otro refleja que el anterior queda libre.
    await click(el('1B'));
    http.expectOne('/api/seats/s1B/hold').flush({ heldUntil: inFiveMinutes() });
    await settle(fixture);
    expect(el('1A').getAttribute('aria-label')).toContain('libre');
    expect(el('1B').getAttribute('aria-label')).toContain('bloqueado por ti');

    await click(button(fixture, 'Continuar al pago'));
    await click(button(fixture, 'Volver al mapa'));
    await click(button(fixture, 'Continuar al pago'));
    const name = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
      '[name=passenger]',
    )!;
    await fixture.whenStable();
    name.value = ' Ana ';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await click(button(fixture, 'Confirmar reserva'));
    const post = http.expectOne('/api/bookings');
    expect(post.request.body).toEqual({
      seatId: 's1B',
      passengerName: 'Ana',
      paymentToken: 'tok_ok',
    });
    expect(post.request.headers.get('Idempotency-Key')).toBeTruthy();
    post.flush({
      code: 'ABC123',
      passengerName: 'Ana',
      seatLabel: '1B',
      amount: 1000,
      currency: 'COP',
    });
    await load([seat('1B', { status: 'BOOKED' })]);
    expect(text(fixture)).toContain('ABC123');
    expect(text(fixture)).toContain('El asiento quedó reservado');
    fixture.destroy();
  });

  it('si el pago falla y el bloqueo se perdió, ofrece elegir otro', async () => {
    const { http, fixture, load, click } = render(false);
    await load([seat('1C', { status: 'HELD', heldByMe: true, heldUntil: inFiveMinutes() })]);
    await click(button(fixture, 'Continuar al pago'));
    const component = fixture.componentInstance as unknown as {
      confirm(p: { passengerName: string; token: 'tok_ok' }): void;
    };
    component.confirm({ passengerName: 'Ana', token: 'tok_ok' });
    http.expectOne('/api/bookings').flush({ message: 'Venció' }, { status: 409, statusText: 'x' });
    await load([seat('1C', { status: 'HELD' })]);
    expect(text(fixture)).toContain('No se pudo confirmar.');
    await click(button(fixture, 'Elegir otro asiento'));
    expect(text(fixture)).not.toContain('No se pudo confirmar.');
    // Sin asiento propio, confirmar no envía nada.
    component.confirm({ passengerName: 'Ana', token: 'tok_ok' });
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

    await click(button(fixture, 'Liberar asiento'));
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
