import { Global, Module } from '@nestjs/common';
import { IDEMPOTENCY_STORE, UNIT_OF_WORK } from '../../shared-kernel/index.js';
import { PrismaIdempotencyStore } from '../idempotency/prisma-idempotency.store.js';
import { PrismaService } from './prisma.service.js';
import { PrismaUnitOfWork, TransactionHost } from './transaction-host.js';

@Global()
@Module({
  providers: [
    PrismaService,
    TransactionHost,
    { provide: UNIT_OF_WORK, useClass: PrismaUnitOfWork },
    { provide: IDEMPOTENCY_STORE, useClass: PrismaIdempotencyStore },
  ],
  exports: [PrismaService, TransactionHost, UNIT_OF_WORK, IDEMPOTENCY_STORE],
})
export class DatabaseModule {}
