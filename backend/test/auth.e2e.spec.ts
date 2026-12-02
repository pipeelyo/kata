import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../src/app.module.js';
import {
  AUTH_PROVIDER,
  InvalidCredentialsError,
  RegistrationError,
  type Session,
} from '../src/platform/auth/auth.types.js';
import { JWT_VERIFIER, JwtVerifier } from '../src/platform/auth/jwt-verifier.js';
import { PrismaService } from '../src/platform/database/prisma.service.js';
import { err, ok } from '../src/shared-kernel/index.js';
import { setupApp } from '../src/setup.js';

const ISS = 'https://test.supabase.co/auth/v1';

describe('auth (e2e)', () => {
  let app: INestApplication;
  let session: Session;
  const provider = {
    signIn: vi.fn(),
    refresh: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    const { publicKey, privateKey } = await generateKeyPair('ES256');
    const jwk = { ...(await exportJWK(publicKey)), kid: 'k', alg: 'ES256' };
    const token = await new SignJWT({ email: 'a@b.test' })
      .setProtectedHeader({ alg: 'ES256', kid: 'k' })
      .setSubject('user-1')
      .setIssuer(ISS)
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(privateKey);
    session = {
      accessToken: token,
      refreshToken: 'refresh-token-secret',
      expiresIn: 3600,
      user: { id: 'user-1', email: 'a@b.test' },
    };
    provider.signIn.mockImplementation(async (_e: string, p: string) =>
      p === 'bien' ? ok(session) : err(new InvalidCredentialsError()),
    );
    provider.refresh.mockImplementation(async (t: string) =>
      t === session.refreshToken ? ok(session) : err(new InvalidCredentialsError()),
    );

    app = (
      await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(PrismaService)
        .useValue({ $queryRaw: vi.fn().mockResolvedValue([1]) })
        .overrideProvider(AUTH_PROVIDER)
        .useValue(provider)
        .overrideProvider(JWT_VERIFIER)
        .useValue(new JwtVerifier(createLocalJWKSet({ keys: [jwk] }), ISS))
        .compile()
    ).createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  const agent = () => request.agent(app.getHttpServer());
  const csrf = async (a: ReturnType<typeof agent>) =>
    (await a.get('/api/auth/csrf').expect(200)).body.csrfToken as string;

  it('rutas protegidas → 401 sin cookie; /health sigue público', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).get('/health').expect(200);
  });

  it('POST sin token CSRF → 403, con token incorrecto → 403', async () => {
    const a = agent();
    await a.post('/api/auth/login').send({ email: 'a@b.test', password: 'bien' }).expect(403);
    await csrf(a);
    await a
      .post('/api/auth/login')
      .set('x-csrf-token', 'otro.token')
      .send({ email: 'a@b.test', password: 'bien' })
      .expect(403);
  });

  it('login incorrecto → 401 genérico', async () => {
    const a = agent();
    const t = await csrf(a);
    const res = await a
      .post('/api/auth/login')
      .set('x-csrf-token', t)
      .send({ email: 'a@b.test', password: 'mal' })
      .expect(401);
    expect(res.body.message).toBe('Credenciales inválidas');
  });

  it('registro: entra con cookies, pide confirmar el correo o falla sin detallar', async () => {
    const a = agent();
    const t = await csrf(a);
    const register = (password: string) =>
      a.post('/api/auth/register').set('x-csrf-token', t).send({ email: 'A@b.test', password });
    const strong = `Aa1-${randomUUID()}`;

    await register('sinmayuscula1').expect(400);
    await register('Corta1').expect(400);
    expect(provider.signUp).not.toHaveBeenCalled();

    provider.signUp.mockResolvedValueOnce(ok(session));
    const entered = await register(strong).expect(200);
    expect(provider.signUp).toHaveBeenLastCalledWith('a@b.test', strong);
    expect(entered.body).toEqual({ user: session.user });
    expect(entered.headers['set-cookie']).toBeDefined();

    provider.signUp.mockResolvedValueOnce(ok(null));
    const pending = await register(strong).expect(200);
    expect(pending.body).toEqual({ user: null });
    expect(pending.headers['set-cookie']).toBeUndefined();

    provider.signUp.mockResolvedValueOnce(err(new RegistrationError()));
    const failed = await register(strong).expect(422);
    expect(failed.body.message).toContain('No se pudo crear la cuenta');
  });

  it('valida la entrada: email inválido y campos de más → 400', async () => {
    const a = agent();
    const t = await csrf(a);
    await a
      .post('/api/auth/login')
      .set('x-csrf-token', t)
      .send({ email: 'no', password: 'x' })
      .expect(400);
    await a
      .post('/api/auth/login')
      .set('x-csrf-token', t)
      .send({ email: 'a@b.test', password: 'bien', admin: true })
      .expect(400);
  });

  it('login ok: cookies httpOnly, tokens fuera del cuerpo, /me funciona', async () => {
    const a = agent();
    const t = await csrf(a);
    const res = await a
      .post('/api/auth/login')
      .set('x-csrf-token', t)
      .send({ email: 'a@b.test', password: 'bien' })
      .expect(200);

    expect(res.body).toEqual({ user: session.user });
    expect(JSON.stringify(res.body)).not.toContain(session.accessToken);
    const cookies = (res.headers['set-cookie'] as unknown as string[]).join('\n');
    expect(cookies).toMatch(/kata_at=.*HttpOnly.*SameSite=Lax|kata_at=.*SameSite=Lax.*HttpOnly/s);
    expect(cookies).toContain('kata_rt=');
    for (const c of res.headers['set-cookie'] as unknown as string[])
      expect(c).toContain('HttpOnly');

    const me = await a.get('/api/auth/me').expect(200);
    expect(me.body.user.id).toBe('user-1');
  });

  it('refresh rota la sesión; sin cookie o con cookie mala → 401', async () => {
    const a = agent();
    const t = await csrf(a);
    await a
      .post('/api/auth/login')
      .set('x-csrf-token', t)
      .send({ email: 'a@b.test', password: 'bien' });
    await a.post('/api/auth/refresh').set('x-csrf-token', t).expect(200);
    expect(provider.refresh).toHaveBeenCalledWith('refresh-token-secret');

    const b = agent();
    const tb = await csrf(b);
    await b.post('/api/auth/refresh').set('x-csrf-token', tb).expect(401);
  });

  it('logout revoca en el proveedor y borra las cookies', async () => {
    const a = agent();
    const t = await csrf(a);
    await a
      .post('/api/auth/login')
      .set('x-csrf-token', t)
      .send({ email: 'a@b.test', password: 'bien' });
    const res = await a.post('/api/auth/logout').set('x-csrf-token', t).expect(204);
    expect(provider.signOut).toHaveBeenCalledWith(session.accessToken);
    expect((res.headers['set-cookie'] as unknown as string[]).join('\n')).toMatch(/kata_at=;/);
    await a.get('/api/auth/me').expect(401);
  });

  it('rate limit estricto en /auth/login (429)', async () => {
    const a = agent();
    const t = await csrf(a);
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) {
      codes.push(
        (
          await a
            .post('/api/auth/login')
            .set('x-csrf-token', t)
            .send({ email: 'a@b.test', password: 'mal' })
        ).status,
      );
    }
    expect(codes).toContain(429);
  });
});
