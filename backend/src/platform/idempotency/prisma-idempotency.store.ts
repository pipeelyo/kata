import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { IdempotencyStore, StoredResponse } from '../../shared-kernel/index.js';
import { TransactionHost } from '../database/transaction-host.js';

@Injectable()
export class PrismaIdempotencyStore implements IdempotencyStore {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  async claim(scope: string, key: string, requestHash: string) {
    // Candado hasta el fin de la transacción: un duplicado simultáneo no espera, responde "en curso".
    // shortcut: mientras está en curso no se compara el pedido; uno distinto recibe 422 al reintentar.
    const [lock] = await this.tx.client.$queryRaw<{ ok: boolean }[]>`
      SELECT pg_try_advisory_xact_lock(hashtextextended(${`${scope}|${key}`}, 0)) AS ok`;
    if (!lock?.ok) return 'in_progress' as const;
    const inserted = await this.tx.client.$executeRaw`
      INSERT INTO platform.idempotency_keys (scope, key, request_hash)
      VALUES (${scope}, ${key}, ${requestHash})
      ON CONFLICT (scope, key) DO NOTHING`;
    if (inserted === 1) return 'new' as const;
    const row = await this.tx.client.idempotencyKey.findUniqueOrThrow({
      where: { scope_key: { scope, key } },
    });
    if (row.requestHash !== requestHash) return 'mismatch' as const;
    return { status: row.status!, body: row.response };
  }

  async save(scope: string, key: string, response: StoredResponse): Promise<void> {
    await this.tx.client.idempotencyKey.update({
      where: { scope_key: { scope, key } },
      data: { status: response.status, response: response.body as Prisma.InputJsonValue },
    });
  }
}
