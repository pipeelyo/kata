import { randomUUID } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import { jwtVerify, SignJWT } from 'jose';
import { err, ok, type Result } from '../../shared-kernel/index.js';
import type { Env } from '../config/env.js';
import {
  type AuthenticatedUser,
  type AuthProvider,
  InvalidCredentialsError,
  InvalidSessionError,
  RegistrationError,
  type Session,
} from './auth.types.js';

/** Los mismos ids que `prisma/seed.sql`. */
export const LOCAL_USERS: AuthenticatedUser[] = [
  { id: '018f0000-0000-7000-8000-000000000001', email: 'ana@local.test' },
  { id: '018f0000-0000-7000-8000-000000000002', email: 'beto@local.test' },
  { id: '018f0000-0000-7000-8000-000000000003', email: 'admin@local.test' },
];

const TTL_S = 3600;

/** Cuentas registradas en la demo: viven en memoria y las comparten proveedor y verificador. */
const registered = new Map<string, { user: AuthenticatedUser; password: string }>();

/**
 * Autenticación de demostración para correr todo sin Supabase (AUTH_MODE=local, rechazado en
 * producción por la validación de entorno). Implementa el proveedor y el verificador.
 */
export class LocalAuth implements AuthProvider {
  private readonly secret: Uint8Array;
  private readonly password: string;

  constructor(config: ConfigService<Env, true>) {
    this.secret = new TextEncoder().encode(`local:${config.get('CSRF_SECRET', { infer: true })}`);
    this.password = config.get('LOCAL_AUTH_PASSWORD', { infer: true })!;
  }

  async signIn(email: string, password: string): Promise<Result<Session>> {
    const account = registered.get(email);
    const user = account?.user ?? LOCAL_USERS.find((u) => u.email === email);
    const expected = account?.password ?? this.password;
    if (!user || password !== expected) return err(new InvalidCredentialsError());
    return ok(await this.session(user));
  }

  async signUp(email: string, password: string): Promise<Result<Session>> {
    if (registered.has(email) || LOCAL_USERS.some((u) => u.email === email)) {
      return err(new RegistrationError());
    }
    const user = { id: randomUUID(), email };
    registered.set(email, { user, password });
    return ok(await this.session(user));
  }

  async refresh(token: string): Promise<Result<Session>> {
    const user = await this.verify(token, 'refresh');
    return user ? ok(await this.session(user)) : err(new InvalidSessionError());
  }

  async signOut(): Promise<void> {}

  async verify(token: string, use = 'access'): Promise<AuthenticatedUser | null> {
    try {
      const { payload } = await jwtVerify(token, this.secret, { algorithms: ['HS256'] });
      if (payload.use !== use) return null;
      const users = [...LOCAL_USERS, ...[...registered.values()].map((a) => a.user)];
      return users.find((u) => u.id === payload.sub) ?? null;
    } catch {
      return null;
    }
  }

  private async session(user: AuthenticatedUser): Promise<Session> {
    const sign = (use: string, exp: string) =>
      new SignJWT({ use })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setExpirationTime(exp)
        .sign(this.secret);
    return {
      accessToken: await sign('access', `${TTL_S}s`),
      refreshToken: await sign('refresh', '7d'),
      expiresIn: TTL_S,
      user,
    };
  }
}
