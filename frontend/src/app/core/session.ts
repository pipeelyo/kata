import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthResponse, AuthUser, RegisterResponse } from '@repo/contracts';
import { firstValueFrom } from 'rxjs';
import { apiUrl } from './api';

@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  readonly user = signal<AuthUser | null>(null);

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
    return this.user();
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
    await firstValueFrom(this.http.post(profile, {}));
    // La cuenta ya existe: si el nombre no se guarda, no se bloquea la entrada.
    if (displayName) {
      await firstValueFrom(this.http.patch(profile, { displayName })).catch(() => undefined);
    }
    this.user.set(user);
    await this.router.navigateByUrl('/');
  }

  async logout(): Promise<void> {
    await firstValueFrom(this.http.post(apiUrl('/auth/logout'), {}));
    this.user.set(null);
    await this.router.navigateByUrl('/login');
  }
}

export const authGuard: CanActivateFn = async () => {
  const session = inject(SessionStore);
  const router = inject(Router);
  return session.user() || (await session.load()) ? true : router.parseUrl('/login');
};
