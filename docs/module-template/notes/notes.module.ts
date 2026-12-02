import { Module } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../../shared-kernel/index.js';
import { CreateNote } from './application/commands/create-note.js';
import { NOTE_REPOSITORY, type NoteRepository } from './application/ports.js';
import { PrismaNoteRepository } from './infrastructure/prisma-note.repository.js';
import { NotesController } from './interface/notes.controller.js';
import { NOTES_USE_CASES, type NotesUseCases } from './notes.tokens.js';

@Module({
  controllers: [NotesController],
  providers: [
    { provide: NOTE_REPOSITORY, useClass: PrismaNoteRepository },
    {
      // Los casos de uso son clases sin Nest: aquí se cablean con sus puertos.
      provide: NOTES_USE_CASES,
      inject: [NOTE_REPOSITORY, UNIT_OF_WORK, DOMAIN_EVENT_PUBLISHER, CLOCK],
      useFactory: (
        repo: NoteRepository,
        uow: UnitOfWork,
        events: DomainEventPublisher,
        clock: Clock,
      ): NotesUseCases => ({ create: new CreateNote(repo, uow, events, clock) }),
    },
  ],
})
export class NotesModule {}
