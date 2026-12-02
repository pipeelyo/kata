import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '../../../platform/database/transaction-host.js';
import type { Role } from '../domain/role.js';
import type { ProfilePage, ProfileQueries, ProfileView } from '../application/ports.js';

@Injectable()
export class PrismaProfileQueries implements ProfileQueries {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  getById(id: string): Promise<ProfileView | null> {
    return this.tx.client.profile.findUnique({ where: { id } });
  }

  async list({ limit, after }: { limit: number; after?: string }): Promise<ProfilePage> {
    // Paginación por cursor sobre el id: es UUIDv7, o sea ordenable por fecha de creación.
    const rows = await this.tx.client.profile.findMany({
      where: after ? { id: { gt: after } } : undefined,
      orderBy: { id: 'asc' },
      take: limit + 1,
    });
    const items = rows.slice(0, limit);
    return { items, nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null };
  }

  async roleOf(id: string): Promise<Role | null> {
    const row = await this.tx.client.profile.findUnique({ where: { id }, select: { role: true } });
    return row?.role ?? null;
  }
}
