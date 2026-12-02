import {
  type Clock,
  type DomainError,
  type DomainEventPublisher,
  newId,
  ok,
  type Result,
  type UnitOfWork,
} from '../../../../shared-kernel/index.js';
import { Note, type NoteId } from '../../domain/note.js';
import type { NoteRepository } from '../ports.js';

export class CreateNote {
  constructor(
    private readonly repo: NoteRepository,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(input: {
    ownerId: string;
    title: string;
  }): Promise<Result<{ id: string }, DomainError>> {
    // Un `Err` dentro de run() revierte la transacción: cambio, outbox y auditoría juntos.
    return this.uow.run<{ id: string }, DomainError>(async () => {
      const created = Note.create(
        { id: newId<'Note'>() as NoteId, ownerId: input.ownerId, title: input.title },
        this.clock.now(),
      );
      if (!created.ok) return created;
      await this.repo.add(created.value);
      await this.events.publish(created.value.pullEvents());
      return ok({ id: created.value.id });
    });
  }
}
