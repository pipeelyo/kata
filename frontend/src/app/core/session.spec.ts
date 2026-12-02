import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { settle } from '../../testing';
import { errorMessage, sessionInterceptor } from './api';
import { authGuard, sessionGuard, SessionStore } from './session';

const user = { id: 'u1', email: 'a@b.test' };

describe('sesión e interceptor', () => {
  let http: HttpTestingController;
  let session: SessionStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionStore);
  });

  const reply = async (url: string, body: object = {}, status = 200) => {
    await settle();
    const req = http.expectOne(url);
    req.flush(body, { status, statusText: 'x' });
    await settle();
    return req.request;
  };

  it('agrega CSRF, lo renueva ante un 403 y renueva la sesión ante un 401', async () => {
    const client = TestBed.inject(HttpClient);
    const first = firstValueFrom(client.post('/api/x', {}));
    await reply('/api/auth/csrf', { csrfToken: 'uno' });
    expect((await reply('/api/x', {}, 403)).headers.get('X-CSRF-Token')).toBe('uno');
    await reply('/api/auth/csrf', { csrfToken: 'dos' });
    expect((await reply('/api/x', { ok: 1 })).headers.get('X-CSRF-Token')).toBe('dos');
    expect(await first).toEqual({ ok: 1 });

    const second = firstValueFrom(client.get('/api/y'));
    expect((await reply('/api/y', {}, 401)).withCredentials).toBe(true);
    await reply('/api/auth/refresh');
    await reply('/api/y', { ok: 2 });
    expect(await second).toEqual({ ok: 2 });

    const third = firstValueFrom(client.get('/api/z')).catch((e) => errorMessage(e));
    await reply('/api/z', { message: 'Falló' }, 500);
    expect(await third).toBe('Falló');
    expect(errorMessage({})).toBe('No hay conexión con el servidor');
    expect(errorMessage({ status: 0, error: new TypeError('Failed to fetch') })).toBe(
      'No hay conexión con el servidor',
    );
  });

  it('carga la sesión, la renueva si venció o la deja vacía', async () => {
    let result = session.load();
    await reply('/api/auth/me', { user });
    await reply('/api/identity/profiles/me', { role: 'ADMIN' });
    expect(await result).toEqual(user);
    expect(session.isAdmin()).toBe(true);

    result = session.load();
    await reply('/api/auth/me', {}, 401);
    // El interceptor pide el token CSRF antes del POST de renovación, salvo que ya lo tenga.
    await settle();
    http.match('/api/auth/csrf').forEach((r) => r.flush({ csrfToken: 't' }));
    await reply('/api/auth/refresh');
    await reply('/api/auth/me', { user });
    // Sin perfil legible no se asume administrador.
    await reply('/api/identity/profiles/me', {}, 404);
    expect(await result).toEqual(user);
    expect(session.isAdmin()).toBe(false);

    result = session.load();
    await reply('/api/auth/me', {}, 401);
    await reply('/api/auth/refresh', {}, 400);
    expect(await result).toBeNull();
  });

  it('registra: entra y guarda el nombre, o avisa que falta confirmar', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const csrf = async () => {
      await settle();
      http.match('/api/auth/csrf').forEach((r) => r.flush({ csrfToken: 't' }));
    };

    let result = session.register('Ana', user.email, crypto.randomUUID());
    await csrf();
    await reply('/api/auth/register', { user: null });
    expect(await result).toBe(false);
    expect(session.user()).toBeNull();

    result = session.register('Ana', user.email, crypto.randomUUID());
    await csrf();
    await reply('/api/auth/register', { user });
    await reply('/api/identity/profiles/me');
    // Aunque el nombre no se guarde, la cuenta ya existe y se entra.
    expect((await reply('/api/identity/profiles/me', {}, 500)).body).toEqual({
      displayName: 'Ana',
    });
    expect(await result).toBe(true);
    expect(session.user()).toEqual(user);
    expect(navigate).toHaveBeenLastCalledWith('/', { state: undefined });
  });

  it('entra, sale y protege las rutas', async () => {
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const csrf = async () => {
      await settle();
      http.match('/api/auth/csrf').forEach((r) => r.flush({ csrfToken: 't' }));
    };
    const guard = () =>
      TestBed.runInInjectionContext(() =>
        authGuard({} as ActivatedRouteSnapshot, { url: '/flights/f1' } as RouterStateSnapshot),
      ) as Promise<unknown>;

    const login = session.login(user.email, crypto.randomUUID());
    await csrf();
    await reply('/api/auth/login', { user });
    await reply('/api/identity/profiles/me');
    await login;
    expect(navigate).toHaveBeenLastCalledWith('/', { state: undefined });
    expect(await guard()).toBe(true);

    const logout = session.logout();
    await csrf();
    await reply('/api/auth/logout');
    await logout;
    expect(session.user()).toBeNull();
    expect(navigate).toHaveBeenLastCalledWith('/login');

    const denied = guard();
    await reply('/api/auth/me', {}, 401);
    await csrf();
    await reply('/api/auth/refresh', {}, 400);
    expect(String(await denied)).toBe('/login');

    // Una página pública deja pasar sin sesión.
    const open = TestBed.runInInjectionContext(() =>
      sessionGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    ) as Promise<unknown>;
    await reply('/api/auth/me', {}, 401);
    await csrf();
    await reply('/api/auth/refresh', {}, 400);
    expect(await open).toBe(true);

    // Al entrar se vuelve a donde iba.
    const again = session.login(user.email, crypto.randomUUID());
    await csrf();
    await reply('/api/auth/login', { user });
    await reply('/api/identity/profiles/me');
    await again;
    expect(navigate).toHaveBeenLastCalledWith('/flights/f1', { state: undefined });
    expect(session.returnTo).toBeUndefined();
  });
});
