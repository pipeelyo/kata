import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Env } from './platform/config/env.js';
import { FlightGateModule } from './composition/flight-gate.module.js';
import { AppConfigModule } from './platform/config/app-config.module.js';
import { AuthModule } from './platform/auth/auth.module.js';
import { AuditModule } from './modules/audit/index.js';
import { IdentityModule } from './modules/identity/index.js';
import { FlightsModule } from './modules/flights/index.js';
import { ReservationsModule } from './modules/reservations/index.js';
import { RealtimeModule } from './platform/realtime/realtime.module.js';
import { DatabaseModule } from './platform/database/database.module.js';
import { EventsModule } from './platform/events/events.module.js';
import { HealthModule } from './platform/health/health.module.js';
import { LoggingModule } from './platform/logging/logging.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggingModule,
    DatabaseModule,
    EventsModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => [
        { ttl: 60_000, limit: config.get('RATE_LIMIT_PER_MIN', { infer: true }) },
      ],
    }),
    HealthModule,
    AuthModule,
    IdentityModule,
    AuditModule,
    FlightsModule,
    FlightGateModule,
    ReservationsModule,
    RealtimeModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
