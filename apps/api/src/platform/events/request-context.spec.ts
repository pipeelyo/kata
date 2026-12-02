import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { getRequestContext, RequestContextInterceptor } from './request-context.js';

const ctx = (req: unknown) =>
  ({ switchToHttp: () => ({ getRequest: () => req }) }) as unknown as ExecutionContext;

describe('RequestContextInterceptor', () => {
  it('expone request_id y actor al código del handler, también tras un await', async () => {
    let seen: unknown;
    const next: CallHandler = {
      handle: () =>
        new (class {
          subscribe(sub: { next(v: unknown): void; complete(): void }) {
            void (async () => {
              await new Promise((r) => setTimeout(r, 5));
              seen = getRequestContext();
              sub.next('ok');
              sub.complete();
            })();
            return { unsubscribe() {} };
          }
        })() as never,
    };
    const out = new RequestContextInterceptor().intercept(
      ctx({ id: 'req-1', user: { id: 'u-1' } }),
      next,
    );
    await lastValueFrom(out);
    expect(seen).toEqual({ requestId: 'req-1', actorId: 'u-1' });
  });

  it('fuera de una petición no hay contexto', async () => {
    const out = new RequestContextInterceptor().intercept(ctx({}), { handle: () => of(1) });
    await lastValueFrom(out);
    expect(getRequestContext()).toBeUndefined();
  });
});
