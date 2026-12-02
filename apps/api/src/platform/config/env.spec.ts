import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const base = { DATABASE_URL: 'postgresql://u:p@h:6543/db' };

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

  it('rechaza una DATABASE_URL que no es de Postgres', () => {
    expect(() => validateEnv({ CORS_ORIGINS: 'http://a.test', DATABASE_URL: 'mysql://x' })).toThrow(
      /DATABASE_URL/,
    );
  });
});
