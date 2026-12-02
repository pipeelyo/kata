import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { button, settle, setup, text } from '../../testing';
import { App } from '../app';
import { adminGuard, SessionStore } from '../core/session';
import { AdminPage } from './admin.page';

const flight = {
  id: '1',
  code: 'KT1',
  origin: 'BOG',
  destination: 'MDE',
  departsAt: '2031-01-01T10:00:00Z',
  arrivesAt: '2031-01-01T11:00:00Z',
  price: 1,
  currency: 'COP',
  status: 'SCHEDULED',
};

describe('administrar vuelos', () => {
  it('cambia el estado, refleja eventos y muestra los rechazos', async () => {
    const { channel, http } = setup();
    const fixture = TestBed.createComponent(AdminPage);
    const search = () => http.expectOne((r) => r.url === '/api/flights');
    search().flush([flight]);
    await settle(fixture);
    const pressed = (label: string) => button(fixture, label).getAttribute('aria-pressed');
    expect(pressed('Programado')).toBe('true');

    button(fixture, 'Programado').click();
    http.expectNone('/api/flights/1/status');

    button(fixture, 'Cancelado').click();
    const patch = http.expectOne('/api/flights/1/status');
    expect(patch.request.body).toEqual({ status: 'CANCELLED' });
    patch.flush({});
    await settle(fixture);
    expect(pressed('Cancelado')).toBe('true');
    expect(text(fixture)).toContain('Vuelo KT1: Cancelado.');

    button(fixture, 'Retrasado').click();
    http
      .expectOne('/api/flights/1/status')
      .flush({ message: 'Sin permiso' }, { status: 403, statusText: 'x' });
    await settle(fixture);
    expect(text(fixture)).toContain('Sin permiso');
    expect(pressed('Cancelado')).toBe('true');

    channel.handlers.state('live');
    channel.handlers.event({ type: 'FlightStatusChanged', flightId: '1', status: 'SOLD_OUT' });
    fixture.detectChanges();
    expect(pressed('Agotado')).toBe('true');

    channel.handlers.resync();
    search().flush({}, { status: 500, statusText: 'x' });
    await settle(fixture);
    (fixture.nativeElement as HTMLElement)
      .querySelector('form')!
      .dispatchEvent(new Event('submit'));
    search().flush([]);
    await settle(fixture);
    expect(text(fixture)).toContain('No hay vuelos para esa búsqueda.');
    fixture.destroy();
    expect(channel.sub.closed).toBe(true);
  });

  it('el enlace y la ruta solo son para el administrador', async () => {
    setup();
    const session = TestBed.inject(SessionStore);
    session.user.set({ id: 'u', email: 'a@b.test' });
    const guard = () =>
      TestBed.runInInjectionContext(() =>
        adminGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
      ) as Promise<unknown>;
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(text(fixture)).not.toContain('Administrar vuelos');
    expect(String(await guard())).toBe(String(TestBed.inject(Router).parseUrl('/')));

    session.isAdmin.set(true);
    fixture.detectChanges();
    expect(text(fixture)).toContain('Administrar vuelos');
    expect(await guard()).toBe(true);
  });
});
