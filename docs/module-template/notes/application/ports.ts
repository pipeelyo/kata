import type { Note } from '../domain/note.js';

/** Puerto de escritura: la aplicación lo define, infraestructura lo implementa. */
export interface NoteRepository {
  add(note: Note): Promise<void>;
}
export const NOTE_REPOSITORY = Symbol('NOTE_REPOSITORY');
