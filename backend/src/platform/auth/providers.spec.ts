import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { SignJWT } from 'jose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalAuth } from './local-auth.js';
import { SupabaseAuthProvider } from './supabase-auth.provider.js';

const auth = { signInWithPassword: vi.fn(), refreshSession: vi.fn(), signUp: vi.fn() };
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth }) }));

const config = (values: Record<string, string>) => new ConfigService(values) as never;
const session = (email?: string) => ({
  access_token: 'a',
  refresh_token: 'r',
  expires_in: 60,
  user: { id: 'u1', email },
});
const apiError = (status?: number) => Object.assign(new Error('x'), { status });

describe('SupabaseAuthProvider', () => {
  const provider = new SupabaseAuthProvider(
    config({ SUPABASE_URL: 'https://x.test/', SUPABASE_PUBLISHABLE_KEY: 'k' }),
  );
  afterEach(() => vi.unstubAllGlobals());

  it('inicia sesión y traduce la respuesta', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({
      data: { session: session('a@b.test') },
      error: null,
    });
    expect(await provider.signIn('a@b.test', 'p')).toEqual({
      ok: true,
      value: {
        accessToken: 'a',
        refreshToken: 'r',
        expiresIn: 60,
        user: { id: 'u1', email: 'a@b.test' },
      },
    });
  });

  it('un 4xx es un error de negocio; un 5xx o de red se lanza', async () => {
    auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: apiError(400) });
    expect(await provider.signIn('a', 'b')).toMatchObject({
      ok: false,
      error: { code: 'INVALID_CREDENTIALS' },
    });
    auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: apiError(503) });
    await expect(provider.signIn('a', 'b')).rejects.toThrow('x');
    auth.signInWithPassword.mockResolvedValueOnce({ data: {}, error: apiError() });
    await expect(provider.signIn('a', 'b')).rejects.toThrow('x');
    auth.signInWithPassword.mockResolvedValueOnce({ data: { session: null }, error: null });
    await expect(provider.signIn('a', 'b')).rejects.toThrow('no devolvió sesión');
  });

  it('registra: con sesión, pendiente de confirmar o rechazado', async () => {
    auth.signUp.mockResolvedValueOnce({ data: { session: session('a@b.test') }, error: null });
    expect(await provider.signUp('a@b.test', 'p')).toMatchObject({
      ok: true,
      value: { accessToken: 'a' },
    });
    auth.signUp.mockResolvedValueOnce({ data: { session: null }, error: null });
    expect(await provider.signUp('a@b.test', 'p')).toEqual({ ok: true, value: null });
    auth.signUp.mockResolvedValueOnce({ data: {}, error: apiError(422) });
    expect(await provider.signUp('a@b.test', 'p')).toMatchObject({
      ok: false,
      error: { code: 'REGISTRATION_FAILED' },
    });
  });

  it('renueva la sesión o la rechaza', async () => {
    auth.refreshSession.mockResolvedValueOnce({ data: { session: session() }, error: null });
    expect(await provider.refresh('r')).toMatchObject({
      ok: true,
      value: { user: { email: null } },
    });
    auth.refreshSession.mockResolvedValueOnce({ data: { session: null }, error: null });
    expect(await provider.refresh('r')).toMatchObject({ ok: false });
    auth.refreshSession.mockResolvedValueOnce({ data: { session: null }, error: apiError(401) });
    expect(await provider.refresh('r')).toMatchObject({
      ok: false,
      error: { code: 'INVALID_SESSION' },
    });
  });

  it('cierra sesión en el proveedor y no falla si está caído', async () => {
    const fetch = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('fetch', fetch);
    await provider.signOut('tok');
    expect(fetch.mock.calls[0]![0]).toBe('https://x.test/auth/v1/logout?scope=local');
    fetch.mockRejectedValueOnce(new Error('red'));
    await expect(provider.signOut('tok')).resolves.toBeUndefined();
  });
});

describe('LocalAuth', () => {
  const clave = randomUUID();
  const local = new LocalAuth(config({ CSRF_SECRET: 's'.repeat(32), LOCAL_AUTH_PASSWORD: clave }));
  const login = () => local.signIn('ana@local.test', clave);

  it('rechaza usuario o contraseña incorrectos', async () => {
    expect((await local.signIn('nadie@local.test', clave)).ok).toBe(false);
    expect((await local.signIn('ana@local.test', randomUUID())).ok).toBe(false);
  });

  it('distingue access de refresh y rechaza basura o usuarios desconocidos', async () => {
    const s = await login();
    if (!s.ok) throw new Error('sin sesión');
    expect(await local.verify(s.value.accessToken)).toMatchObject({ email: 'ana@local.test' });
    expect(await local.verify(s.value.refreshToken)).toBeNull();
    expect(await local.verify('basura')).toBeNull();
    expect((await local.refresh(s.value.refreshToken)).ok).toBe(true);
    expect((await local.refresh(s.value.accessToken)).ok).toBe(false);
    const stranger = await new SignJWT({ use: 'access' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('otro')
      .sign(new TextEncoder().encode(`local:${'s'.repeat(32)}`));
    expect(await local.verify(stranger)).toBeNull();
    await expect(local.signOut()).resolves.toBeUndefined();
  });
});
