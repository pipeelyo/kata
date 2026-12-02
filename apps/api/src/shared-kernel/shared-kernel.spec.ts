import { describe, expect, it } from 'vitest';
import { err, newId, NotFoundError, ok, uuidv7 } from './index.js';

describe('Result', () => {
  it('ok y err se distinguen por el discriminante', () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
    const r = err(new NotFoundError());
    expect(r.ok).toBe(false);
    expect(r.error.code).toBe('NOT_FOUND');
  });
});

describe('uuidv7', () => {
  it('tiene formato v7 y es ordenable por tiempo', () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
    expect(newId<'x'>()).toHaveLength(36);
  });
});
