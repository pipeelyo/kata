import { Module } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../../shared-kernel/index.js';
import { FLIGHT_REPOSITORY, type FlightRepository } from './application/ports.js';
import { ChangeFlightStatus, SearchFlights } from './application/use-cases.js';
import { PrismaFlightRepository } from './infrastructure/prisma-flight.repository.js';
import { FlightsController } from './interface/flights.controller.js';

@Module({
  controllers: [FlightsController],
  providers: [
    { provide: FLIGHT_REPOSITORY, useClass: PrismaFlightRepository },
    {
      provide: SearchFlights,
      inject: [FLIGHT_REPOSITORY],
      useFactory: (repo: FlightRepository) => new SearchFlights(repo),
    },
    {
      provide: ChangeFlightStatus,
      inject: [FLIGHT_REPOSITORY, UNIT_OF_WORK, DOMAIN_EVENT_PUBLISHER, CLOCK],
      useFactory: (r: FlightRepository, u: UnitOfWork, e: DomainEventPublisher, c: Clock) =>
        new ChangeFlightStatus(r, u, e, c),
    },
  ],
  exports: [FLIGHT_REPOSITORY],
})
export class FlightsModule {}
