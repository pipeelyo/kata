import type { CreateNote } from './application/commands/create-note.js';

export interface NotesUseCases {
  create: CreateNote;
}
export const NOTES_USE_CASES = Symbol('NOTES_USE_CASES');
