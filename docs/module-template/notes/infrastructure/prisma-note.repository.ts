import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '../../../platform/database/transaction-host.js';
import type { NoteRepository } from '../application/ports.js';
import type { Note } from '../domain/note.js';

@Injectable()
export class PrismaNoteRepository implements NoteRepository {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  async add(n: Note): Promise<void> {
    // `tx.client` es la transacción activa del Unit of Work. Solo el schema propio: `notes`.
    await this.tx.client.$executeRaw`
      INSERT INTO notes.notes (id, owner_id, title, created_at)
      VALUES (${n.id}::uuid, ${n.ownerId}::uuid, ${n.title}, ${n.createdAt})`;
  }
}
