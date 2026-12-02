import {
  AggregateRoot,
  type Id,
  newEvent,
  err,
  ok,
  type Result,
  ValidationError,
} from '../../../shared-kernel/index.js';

export type NoteId = Id<'Note'>;

const MAX_TITLE = 120;

/** El dominio solo importa shared-kernel: sin Nest, Prisma ni librerías (lo exige `pnpm boundaries`). */
export class Note extends AggregateRoot {
  private constructor(
    readonly id: NoteId,
    readonly ownerId: string,
    readonly title: string,
    readonly createdAt: Date,
  ) {
    super();
  }

  static create(
    input: { id: NoteId; ownerId: string; title: string },
    now: Date,
  ): Result<Note, ValidationError> {
    const title = input.title.trim();
    if (title.length === 0 || title.length > MAX_TITLE) {
      return err(new ValidationError(`El título debe tener entre 1 y ${MAX_TITLE} caracteres`));
    }
    const note = new Note(input.id, input.ownerId, title, now);
    // Todo cambio de estado registra un evento: el outbox lo publica y auditoría lo guarda.
    // before/after SIN datos personales: el log de auditoría no se puede borrar.
    note.record(
      newEvent({
        type: 'notes.note.created',
        aggregateType: 'Note',
        aggregateId: input.id,
        occurredAt: now,
        actorId: input.ownerId,
        before: null,
        after: { titleLength: title.length },
      }),
    );
    return ok(note);
  }
}
