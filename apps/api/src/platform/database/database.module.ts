import { Global, Module } from '@nestjs/common';
import { UNIT_OF_WORK } from '../../shared-kernel/index.js';
import { PrismaService } from './prisma.service.js';
import { PrismaUnitOfWork, TransactionHost } from './transaction-host.js';

@Global()
@Module({
  providers: [
    PrismaService,
    TransactionHost,
    { provide: UNIT_OF_WORK, useClass: PrismaUnitOfWork },
  ],
  exports: [PrismaService, TransactionHost, UNIT_OF_WORK],
})
export class DatabaseModule {}
