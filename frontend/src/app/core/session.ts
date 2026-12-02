import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthResponse, AuthUser, RegisterResponse } from '@repo/contracts';
import { firstValueFrom } from 'rxjs';
import { apiUrl } from './api';

type Role = { role: 'USER' | 'ADMIN' };

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly user = signal<AuthUser | null>(null);
  /** Solo decide qué se muestra: el permiso lo exige la API en cada petición. */
  readonly isAdmin = signal(false);
  /** Adónde iba quien tuvo que iniciar sesión. */
  returnTo?: { url: string; state?: Record<string, unknown> };

  /** Consulta la sesión; si el access token venció, el interceptor no renueva rutas /auth. */
  async load(): Promise<AuthUser | null> {
    const me = () => firstValueFrom(this.http.get<AuthResponse>(apiUrl('/auth/me')));
    try {
      this.user.set((await me()).user);
    } catch {
      try {
        await firstValueFrom(this.http.post(apiUrl('/auth/refresh'), {}));
        this.user.set((await me()).user);
      } catch {
        this.user.set(null);
      }
    }
    this.isAdmin.set(!!this.user() && (await this.readRole()));
    return this.user();
  }

  private async readRole(): Promise<boolean> {
    return firstValueFrom(this.http.get<Role>(apiUrl('/identity/profiles/me'))).then(
      (p) => p.role === 'ADMIN',
      () => false,
    );
  }

  async login(email: string, password: string): Promise<void> {
    const res = await firstValueFrom(
      this.http.post<AuthResponse>(apiUrl('/auth/login'), { email, password }),
    );
    await this.enter(res.user);
  }

  /** Devuelve `false` si la cuenta quedó creada pero falta confirmar el correo. */
  async register(displayName: string, email: string, password: string): Promise<boolean> {
    const res = await firstValueFrom(
      this.http.post<RegisterResponse>(apiUrl('/auth/register'), { email, password }),
    );
    if (!res.user) return false;
    await this.enter(res.user, displayName);
    return true;
  }

  private async enter(user: AuthUser, displayName?: string): Promise<void> {
    const profile = apiUrl('/identity/profiles/me');
    const { role } = await firstValueFrom(this.http.post<Role>(profile, {}));
    // La cuenta ya existe: si el nombre no se guarda, no se bloquea la entrada.
    if (displayName) {
      await firstValueFrom(this.http.patch(profile, { displayName })).catch(() => undefined);
    }
    this.isAdmin.set(role === 'ADMIN');
    this.user.set(user);
    const { url, state } = this.returnTo ?? { url: '/' };
    this.returnTo = undefined;
    await this.router.navigateByUrl(url, { state });
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post(apiUrl('/auth/logout'), {}));
    this.user.set(null);
    this.isAdmin.set(false);
    this.returnTo = undefined;
    await this.router.navigateByUrl('/login');
  }
}

/** Páginas públicas: carga la sesión si la hay, sin exigirla. */
export const sessionGuard: CanActivateFn = async () => {
  const session = inject(SessionStore);
  if (!session.user()) await session.load();
  return true;
};

export const authGuard: CanActivateFn = async (_route, { url }) => {
  const session = inject(SessionStore);
  const router = inject(Router);
  const state = router.currentNavigation()?.extras.state;
  if (session.user() || (await session.load())) return true;
  session.returnTo = { url, state };
  return router.parseUrl('/login');
};

export const adminGuard: CanActivateFn = async () => {
  const session = inject(SessionStore);
  const router = inject(Router);
  if (!session.user() && !(await session.load())) return router.parseUrl('/login');
  return session.isAdmin() ? true : router.parseUrl('/');
};
