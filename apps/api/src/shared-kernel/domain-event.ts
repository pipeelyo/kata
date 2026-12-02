import { uuidv7 } from './ids.js';

/**
 * Hecho ocurrido en el dominio. `before`/`after` alimentan la auditoría: NO deben llevar datos
 * personales (la auditoría es append-only y no se puede borrar), solo lo mínimo para entender el cambio.
 */
export interface DomainEvent {
  readonly id: string;
  readonly type: string;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly occurredAt: Date;
  readonly actorId: string | null;
  readonly before: Record<string, unknown> | null;
  readonly after: Record<string, unknown> | null;
}

export const newEvent = (
  p: Omit<DomainEvent, 'id' | 'occurredAt'> & { occurredAt: Date },
): DomainEvent => ({
  id: uuidv7(),
  ...p,
});
