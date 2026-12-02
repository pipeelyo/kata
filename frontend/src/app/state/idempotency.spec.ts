import { describe, expect, it } from 'vitest';
import { nextAttempt } from './idempotency';

describe('nextAttempt', () => {
  let n = 0;
  const key = () => `k${++n}`;

  it('reintentar el mismo pedido reutiliza la clave; un pedido distinto la cambia', () => {
    const first = nextAttempt({ body: '', key: '' }, 'a', key);
    expect(nextAttempt(first, 'a', key).key).toBe(first.key);
    expect(nextAttempt(first, 'b', key).key).not.toBe(first.key);
  });
});
