import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { READINESS_CHECKS } from './readiness.js';

@Module({
  controllers: [HealthController],
  // Vacío por ahora; la etapa 3 registra aquí el ping a la BD.
  providers: [{ provide: READINESS_CHECKS, useValue: [] }],
  exports: [READINESS_CHECKS],
})
export class HealthModule {}
