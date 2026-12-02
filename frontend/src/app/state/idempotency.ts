export interface Attempt {
  body: string;
  key: string;
}

/** La misma Idempotency-Key mientras el pedido sea el mismo. */
export const nextAttempt = (last: Attempt, body: string, newKey: () => string): Attempt =>
  last.body === body ? last : { body, key: newKey() };
