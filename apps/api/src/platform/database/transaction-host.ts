import { AsyncLocalStorage } from 'node:async_hooks';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from './prisma.service.js';
import type { Result, UnitOfWork } from '../../shared-kernel/index.js';

/**
 * Entrega el cliente de Prisma "actual": el de la transacción si hay un UnitOfWork en curso,
 * o el normal si no. Así los repositorios no saben nada de transacciones.
 */
@Injectable()
export class TransactionHost {
  readonly store = new AsyncLocalStorage<Prisma.TransactionClient>();

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  get client(): Prisma.TransactionClient {
    return this.store.getStore() ?? this.prisma;
  }
}

class Rollback<R> extends Error {
  constructor(readonly result: R) {
    super('rollback');
  }
}

@Injectable()
export class PrismaUnitOfWork implements UnitOfWork {
  constructor(
    @Inject(TransactionHost) private readonly host: TransactionHost,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async run<T, E>(work: () => Promise<Result<T, E>>): Promise<Result<T, E>> {
    if (this.host.store.getStore()) return work(); // ya hay transacción: se une a ella
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const result = await this.host.store.run(tx, work);
          if (!result.ok) throw new Rollback(result); // error de negocio ⇒ revertir
          return result;
        },
        { maxWait: 5000, timeout: 10_000 },
      );
    } catch (e) {
      if (e instanceof Rollback) return e.result as Result<T, E>;
      throw e;
    }
  }
}
