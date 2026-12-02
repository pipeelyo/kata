import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const base = {
  DATABASE_URL: 'postgresql://u:p@h:6543/db',
  SUPABASE_URL: 'https://x.supabase.co',
  SUPABASE_PUBLISHABLE_KEY: 'pk',
  CSRF_SECRET: 'a'.repeat(32),
};

describe('validateEnv', () => {
  it('aplica defaults y parte CORS_ORIGINS', () => {
    const env = validateEnv({ ...base, CORS_ORIGINS: 'http://a.test, http://b.test' });
    expect(env.PORT).toBe(8080);
    expect(env.DB_POOL_MAX).toBe(5);
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('falla si falta una variable obligatoria', () => {
    expect(() => validateEnv({})).toThrow(/CORS_ORIGINS/);
  });

  it('SameSite=None exige cookies Secure', () => {
    const e = { ...base, CORS_ORIGINS: 'http://a.test', COOKIE_SAMESITE: 'none' };
    expect(() => validateEnv({ ...e, COOKIE_SECURE: 'false' })).toThrow(/SameSite=None/);
    expect(validateEnv({ ...e, COOKIE_SECURE: 'true' }).COOKIE_SAMESITE).toBe('none');
  });

  it('rechaza una DATABASE_URL que no es de Postgres', () => {
    expect(() =>
      validateEnv({ ...base, CORS_ORIGINS: 'http://a.test', DATABASE_URL: 'mysql://x' }),
    ).toThrow(/DATABASE_URL/);
  });
});
