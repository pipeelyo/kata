import type { DomainEvent } from './domain-event.js';
import type { Result } from './result.js';

/** Todo lo que haga `work` ocurre en una transacción; si devuelve un error, se revierte. */
export interface UnitOfWork {
  run<T, E>(work: () => Promise<Result<T, E>>): Promise<Result<T, E>>;
}
export const UNIT_OF_WORK = Symbol('UNIT_OF_WORK');

/** Publica eventos de dominio. Se llama DENTRO del UnitOfWork para que viajen con el cambio. */
export interface DomainEventPublisher {
  publish(events: DomainEvent[]): Promise<void>;
}
export const DOMAIN_EVENT_PUBLISHER = Symbol('DOMAIN_EVENT_PUBLISHER');

export interface Clock {
  now(): Date;
}
export const CLOCK = Symbol('CLOCK');
export const systemClock: Clock = { now: () => new Date() };

export interface StoredResponse {
  status: number;
  body: unknown;
}
/** Reintentos seguros. Se usa DENTRO del UnitOfWork: la clave se guarda solo si el cambio se confirma. */
export interface IdempotencyStore {
  /**
   * 'new' = nadie la usó; 'in_progress' = otra solicitud la está usando ahora;
   * 'mismatch' = misma clave con otro pedido; o la respuesta ya guardada.
   */
  claim(
    scope: string,
    key: string,
    requestHash: string,
  ): Promise<'new' | 'in_progress' | 'mismatch' | StoredResponse>;
  save(scope: string, key: string, response: StoredResponse): Promise<void>;
}
export const IDEMPOTENCY_STORE = Symbol('IDEMPOTENCY_STORE');
