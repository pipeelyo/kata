import { Module } from '@nestjs/common';
import { databaseReadiness } from '../database/database.readiness.js';
import { PrismaService } from '../database/prisma.service.js';
import { HealthController } from './health.controller.js';
import { READINESS_CHECKS } from './readiness.js';

@Module({
  controllers: [HealthController],
  providers: [
    {
      provide: READINESS_CHECKS,
      inject: [PrismaService],
      useFactory: (prisma: PrismaService) => [databaseReadiness(prisma)],
    },
  ],
})
export class HealthModule {}
