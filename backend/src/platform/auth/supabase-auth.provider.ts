import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { type Session as SbSession, createClient } from '@supabase/supabase-js';
import type { Env } from '../config/env.js';
import { err, ok, type Result } from '../../shared-kernel/index.js';
import {
  type AuthProvider,
  InvalidCredentialsError,
  InvalidSessionError,
  RegistrationError,
  type Session,
} from './auth.types.js';

/** Adaptador de Supabase Auth. Solo se usa desde el servidor; el front nunca lo ve. */
@Injectable()
export class SupabaseAuthProvider implements AuthProvider {
  private readonly url: string;
  private readonly key: string;

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    this.url = config.get('SUPABASE_URL', { infer: true }).replace(/\/$/, '');
    this.key = config.get('SUPABASE_PUBLISHABLE_KEY', { infer: true });
  }

  // Un cliente por operación: el cliente guarda la sesión en memoria y no debe compartirse.
  private client() {
    return createClient(this.url, this.key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }

  async signIn(email: string, password: string): Promise<Result<Session>> {
    const { data, error } = await this.client().auth.signInWithPassword({ email, password });
    if (error) return this.fail(error, new InvalidCredentialsError());
    return ok(toSession(data.session));
  }

  async signUp(email: string, password: string): Promise<Result<Session | null>> {
    const { data, error } = await this.client().auth.signUp({ email, password });
    if (error) return this.fail(error, new RegistrationError());
    return ok(data.session ? toSession(data.session) : null);
  }

  async refresh(refreshToken: string): Promise<Result<Session>> {
    const { data, error } = await this.client().auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (error || !data.session) {
      return error ? this.fail(error, new InvalidSessionError()) : err(new InvalidSessionError());
    }
    return ok(toSession(data.session));
  }

  async signOut(accessToken: string): Promise<void> {
    try {
      await fetch(`${this.url}/auth/v1/logout?scope=local`, {
        method: 'POST',
        headers: { apikey: this.key, Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // Mejor esfuerzo: las cookies se borran igual y el token expira solo.
    }
  }

  /** Error del usuario (4xx) → Result; caída del proveedor (5xx/red) → excepción (500). */
  private fail<E>(error: { status?: number }, domainError: E): Result<never, E> {
    if (error.status !== undefined && error.status < 500) return err(domainError);
    throw error;
  }
}

function toSession(s: SbSession | null): Session {
  if (!s) throw new Error('Supabase no devolvió sesión');
  return {
    accessToken: s.access_token,
    refreshToken: s.refresh_token,
    expiresIn: s.expires_in,
    user: {
      id: s.user.id,
      email: s.user.email ?? null,
    },
  };
}
