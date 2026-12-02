import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

describe('validateEnv', () => {
  it('aplica defaults y parte CORS_ORIGINS', () => {
    const env = validateEnv({ CORS_ORIGINS: 'http://a.test, http://b.test' });
    expect(env.PORT).toBe(8080);
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('falla si falta una variable obligatoria', () => {
    expect(() => validateEnv({})).toThrow(/CORS_ORIGINS/);
  });
});
