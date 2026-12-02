import { AsyncLocalStorage } from 'node:async_hooks';
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import type { AuthedRequest } from '../auth/current-user.decorator.js';

export interface RequestContext {
  requestId: string | null;
  actorId: string | null;
}

const als = new AsyncLocalStorage<RequestContext>();

export const getRequestContext = (): RequestContext | undefined => als.getStore();
export const runWithRequestContext = <T>(ctx: RequestContext, fn: () => T): T => als.run(ctx, fn);

/**
 * Deja el request_id y el actor disponibles para todo el código que corre dentro del handler
 * (así el outbox y la auditoría los toman sin pasarlos por cada función). Se usa un interceptor
 * y no un middleware porque el contexto se propaga de forma fiable alrededor del handler.
 */
@Injectable()
export class RequestContextInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest & { id?: unknown }>();
    const store: RequestContext = {
      requestId: req.id ? String(req.id) : null,
      actorId: req.user?.id ?? null,
    };
    return new Observable((subscriber) =>
      runWithRequestContext(store, () => next.handle().subscribe(subscriber)),
    );
  }
}
