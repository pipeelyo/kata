import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { CsrfService } from './csrf.service.js';

const make = (secret: string) =>
  new CsrfService(new ConfigService({ CSRF_SECRET: secret }) as never);
const a = make('a'.repeat(32));

describe('CsrfService', () => {
  it('acepta un token emitido cuando cookie y header coinciden', () => {
    const t = a.issue();
    expect(a.verify(t, t)).toBe(true);
  });

  it('rechaza si falta cookie o header', () => {
    const t = a.issue();
    expect(a.verify(undefined, t)).toBe(false);
    expect(a.verify(t, undefined)).toBe(false);
  });

  it('rechaza si cookie y header difieren', () => {
    expect(a.verify(a.issue(), a.issue())).toBe(false);
  });

  it('rechaza un token fabricado sin el secreto', () => {
    const forged = `${'x'.repeat(43)}.${'y'.repeat(43)}`;
    expect(a.verify(forged, forged)).toBe(false);
  });

  it('rechaza un token firmado con otro secreto', () => {
    const t = make('b'.repeat(32)).issue();
    expect(a.verify(t, t)).toBe(false);
  });
});
