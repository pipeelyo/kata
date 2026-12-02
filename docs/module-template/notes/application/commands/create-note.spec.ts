import { describe, expect, it } from 'vitest';
import {
  CollectingPublisher,
  FakeUnitOfWork,
  fixedClock,
} from '../../../../shared-kernel/testing.fake.js';
import type { Note } from '../../domain/note.js';
import type { NoteRepository } from '../ports.js';
import { CreateNote } from './create-note.js';

// Los casos de uso se prueban con fakes en memoria: sin Nest ni base de datos.
class InMemoryNotes implements NoteRepository {
  rows: Note[] = [];
  async add(note: Note): Promise<void> {
    this.rows.push(note);
  }
}

const setup = () => {
  const repo = new InMemoryNotes();
  const events = new CollectingPublisher();
  const uow = new FakeUnitOfWork();
  return { repo, events, uow, useCase: new CreateNote(repo, uow, events, fixedClock()) };
};

describe('CreateNote', () => {
  it('guarda la nota y publica notes.note.created', async () => {
    const { repo, events, useCase } = setup();
    const result = await useCase.execute({ ownerId: 'u1', title: '  Hola  ' });
    expect(result.ok).toBe(true);
    expect(repo.rows[0]?.title).toBe('Hola');
    expect(events.events.map((e) => e.type)).toEqual(['notes.note.created']);
  });

  it('un título vacío es un error de validación y no guarda ni publica nada', async () => {
    const { repo, events, useCase } = setup();
    const result = await useCase.execute({ ownerId: 'u1', title: '   ' });
    expect(!result.ok && result.error.code).toBe('VALIDATION');
    expect(repo.rows).toHaveLength(0);
    expect(events.events).toHaveLength(0);
  });
});
