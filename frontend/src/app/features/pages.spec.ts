import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { button, settle, setup, text } from '../../testing';
import { App } from '../app';
import { SessionStore } from '../core/session';
import { FlightsPage } from './flights.page';
import { LoginPage } from './login.page';
import { OccupancyPage } from './occupancy.page';

const flight = (id: string, status: string) => ({
  id,
  code: `KT${id}`,
  origin: 'BOG',
  destination: 'MDE',
  departsAt: '2031-01-01T10:00:00Z',
  arrivesAt: '2031-01-01T11:05:00Z',
  price: 200000,
  currency: 'COP',
  status,
});

describe('barra superior', () => {
  it('con sesión muestra el correo y permite salir', async () => {
    setup();
    const session = TestBed.inject(SessionStore);
    session.user.set({ id: 'u', email: 'a@b.test' } as never);
    const logout = vi.spyOn(session, 'logout').mockResolvedValue();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(text(fixture)).toContain('a@b.test');
    button(fixture, 'Salir').click();
    expect(logout).toHaveBeenCalled();
  });
});

describe('ingreso', () => {
  it('envía las credenciales, muestra el error y la contraseña', async () => {
    setup();
    const login = vi
      .spyOn(TestBed.inject(SessionStore), 'login')
      .mockRejectedValueOnce({ error: { message: 'Credenciales inválidas' } })
      .mockResolvedValue();
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    const form = (fixture.nativeElement as HTMLElement).querySelector('form')!;
    const password = () => form.querySelector<HTMLInputElement>('[name=password]')!;

    button(fixture, 'Mostrar contraseña').click();
    fixture.detectChanges();
    expect(password().type).toBe('text');
    button(fixture, 'Ocultar contraseña').click();
    fixture.detectChanges();
    expect(password().type).toBe('password');

    form.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(text(fixture)).toContain('Credenciales inválidas');
    form.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(login).toHaveBeenCalledTimes(2);
    expect(text(fixture)).not.toContain('Credenciales inválidas');
  });
});

describe('registro', () => {
  it('valida antes de enviar, crea la cuenta y avisa si falta confirmar', async () => {
    setup();
    const session = TestBed.inject(SessionStore);
    const register = vi
      .spyOn(session, 'register')
      .mockRejectedValueOnce({ error: { message: 'No se pudo crear la cuenta.' } })
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);
    const fixture = TestBed.createComponent(LoginPage);
    fixture.detectChanges();
    button(fixture, 'Crear cuenta').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(text(fixture)).toContain('Mínimo 8 caracteres');
    const form = (fixture.nativeElement as HTMLElement).querySelector('form')!;
    const type = (name: string, value: string) => {
      const input = form.querySelector<HTMLInputElement>(`[name=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const send = async () => {
      form.dispatchEvent(new Event('submit'));
      await settle(fixture);
    };

    await send();
    expect(register).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Completa nombre');

    const password = `Aa1-${crypto.randomUUID()}`;
    type('name', ' Ana ');
    type('email', 'ana@b.test');
    type('password', password);
    fixture.detectChanges();
    await send();
    expect(register).toHaveBeenLastCalledWith('Ana', 'ana@b.test', password);
    expect(text(fixture)).toContain('No pudimos crear tu cuenta.');
    await send();
    expect(text(fixture)).not.toContain('No pudimos crear tu cuenta.');
    await send();
    expect(text(fixture)).toContain('Revisa tu correo.');
    expect(text(fixture)).toContain('Ingresa a tu cuenta');
  });
});

describe('búsqueda de vuelos', () => {
  it('carga al entrar, refleja eventos, reintenta y se desconecta', async () => {
    const { channel, http } = setup();
    const fixture = TestBed.createComponent(FlightsPage);
    const search = () => http.expectOne((r) => r.url === '/api/flights');
    // Antes de la primera respuesta, un resync no pide nada más.
    channel.handlers.resync();
    fixture.detectChanges();
    expect(text(fixture)).toContain('Cargando vuelos');

    const first = search();
    expect(first.request.params.get('origin')).toBe('BOG');
    first.flush({ message: 'Caído' }, { status: 500, statusText: 'x' });
    await settle(fixture);
    expect(text(fixture)).toContain('Caído');
    expect(text(fixture)).toContain('Elige origen, destino y fecha.');

    button(fixture, 'Reintentar').click();
    search().flush([flight('1', 'SCHEDULED'), flight('2', 'CANCELLED')]);
    await settle(fixture);
    expect(text(fixture)).toContain('Vuelo KT1');
    expect(text(fixture)).toContain('1 h 5 min');
    expect(text(fixture)).toContain('No disponible');

    const counts = (id: string) => http.expectOne(`/api/flights/${id}/occupancy`);
    counts('1').flush({ available: 58 });
    counts('2').flush({}, { status: 500, statusText: 'x' });
    await settle(fixture);
    expect(text(fixture)).toContain('Quedan 58 sillas');
    // La tarjeta despliega sus acciones al pulsarla; cerradas no reciben foco.
    const root = fixture.nativeElement as HTMLElement;
    const card = root.querySelector<HTMLButtonElement>('.trip-main')!;
    const actions = root.querySelector('.trip-actions')!;
    expect(actions.hasAttribute('inert')).toBe(true);
    for (const open of [true, false]) {
      card.click();
      fixture.detectChanges();
      expect(card.getAttribute('aria-expanded')).toBe(String(open));
      expect(actions.hasAttribute('inert')).toBe(!open);
    }
    // Un bloqueo en un vuelo de la lista actualiza su cantidad; uno ajeno no pide nada.
    for (const [available, shown] of [
      [1, 'Queda 1 silla'],
      [0, 'No quedan sillas libres'],
    ] as const) {
      channel.handlers.event({ type: 'SeatBooked', flightId: '1', seatId: 's' });
      counts('1').flush({ available });
      await settle(fixture);
      expect(text(fixture)).toContain(shown);
    }
    channel.handlers.event({ type: 'SeatBooked', flightId: '9', seatId: 's' });
    http.expectNone('/api/flights/9/occupancy');

    channel.handlers.event({ type: 'FlightStatusChanged', flightId: '1', status: 'SOLD_OUT' });
    channel.handlers.state('live');
    fixture.detectChanges();
    expect(text(fixture)).toContain('Agotado');
    expect(text(fixture)).toContain('En vivo');

    channel.handlers.resync();
    search().flush([]);
    await settle(fixture);
    expect(text(fixture)).toContain('No hay vuelos para esa búsqueda.');

    fixture.destroy();
    expect(channel.sub.closed).toBe(true);
  });
});

describe('ocupación', () => {
  it('pinta los conteos, se actualiza con eventos y muestra errores', async () => {
    history.replaceState({ flight: flight('1', 'SCHEDULED') }, '');
    const { channel, http } = setup();
    const fixture = TestBed.createComponent(OccupancyPage);
    fixture.componentRef.setInput('id', '1');
    fixture.detectChanges();
    expect(text(fixture)).toContain('KT1');
    const url = '/api/flights/1/occupancy';
    http.expectOne(url).flush({ available: 2, held: 1, booked: 1 });
    await settle(fixture);
    expect(text(fixture)).toContain('25 % de ocupación');
    expect(text(fixture)).toContain('4 en total');

    channel.handlers.state('polling');
    channel.handlers.event({ type: 'SeatReleased', flightId: '1', seatId: 's' } as never);
    http.expectOne(url).flush({ available: 0, held: 0, booked: 0 });
    await settle(fixture);
    expect(text(fixture)).toContain('0 % de ocupación');

    channel.handlers.resync();
    http.expectOne(url).flush({}, { status: 0, statusText: 'x' });
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('[role=alert]')).not.toBeNull();

    fixture.destroy();
    expect(channel.sub.closed).toBe(true);
    history.replaceState({}, '');
  });
});
