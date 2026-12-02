import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '../../../platform/database/transaction-host.js';
import { Profile, type ProfileId } from '../domain/profile.js';
import type { ProfileRepository } from '../application/ports.js';

type Row = {
  id: string;
  email: string;
  displayName: string | null;
  role: 'ADMIN' | 'USER';
  createdAt: Date;
  updatedAt: Date;
};

const toDomain = (r: Row) => Profile.rehydrate({ ...r, id: r.id as ProfileId });

@Injectable()
export class PrismaProfileRepository implements ProfileRepository {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  async findById(id: ProfileId): Promise<Profile | null> {
    const row = await this.tx.client.profile.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async add(p: Profile): Promise<boolean> {
    // ON CONFLICT en vez de try/catch: dentro de una transacción un error aborta todo lo siguiente.
    const inserted = await this.tx.client.$executeRaw`
      INSERT INTO identity.profiles (id, email, display_name, role, created_at, updated_at)
      VALUES (${p.id}::uuid, ${p.email}, ${p.displayName}, ${p.role}::identity.role, ${p.createdAt}, ${p.updatedAt})
      ON CONFLICT DO NOTHING`;
    return inserted === 1;
  }

  async save(p: Profile): Promise<void> {
    await this.tx.client.profile.update({
      where: { id: p.id },
      data: { displayName: p.displayName, role: p.role, updatedAt: p.updatedAt },
    });
  }

  async countAdminsForUpdate(): Promise<number> {
    const rows = await this.tx.client.$queryRaw<{ id: string }[]>`
      SELECT id FROM identity.profiles WHERE role = 'ADMIN'::identity.role FOR UPDATE`;
    return rows.length;
  }
}
