import { randomBytes } from 'node:crypto';
import { Module } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
  IDEMPOTENCY_STORE,
  type IdempotencyStore,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../../shared-kernel/index.js';
import { AdminSale } from './application/admin-sale.js';
import { ConfirmBooking } from './application/confirm-booking.js';
import { HoldSeat } from './application/hold-seat.js';
import {
  BOOKING_REPOSITORY,
  type BookingRepository,
  FLIGHT_GATE,
  type FlightGate,
  PAYMENT_GATEWAY,
  type PaymentGateway,
  SEAT_REPOSITORY,
  type SeatRepository,
} from './application/ports.js';
import { GetOccupancy, GetSeatMap } from './application/queries.js';
import { ReleaseSeat } from './application/release-seats.js';
import { FakePaymentGateway, PrismaBookingRepository } from './infrastructure/adapters.js';
import { PrismaSeatRepository } from './infrastructure/prisma-seat.repository.js';
import { ReservationsController } from './interface/reservations.controller.js';

const COMMON = [UNIT_OF_WORK, DOMAIN_EVENT_PUBLISHER, CLOCK];

@Module({
  controllers: [ReservationsController],
  providers: [
    { provide: SEAT_REPOSITORY, useClass: PrismaSeatRepository },
    { provide: BOOKING_REPOSITORY, useClass: PrismaBookingRepository },
    { provide: PAYMENT_GATEWAY, useClass: FakePaymentGateway },
    {
      provide: HoldSeat,
      inject: [SEAT_REPOSITORY, FLIGHT_GATE, ...COMMON],
      useFactory: (
        s: SeatRepository,
        f: FlightGate,
        u: UnitOfWork,
        e: DomainEventPublisher,
        c: Clock,
      ) => new HoldSeat(s, f, u, e, c),
    },
    {
      provide: AdminSale,
      inject: [SEAT_REPOSITORY, FLIGHT_GATE, ...COMMON],
      useFactory: (
        s: SeatRepository,
        f: FlightGate,
        u: UnitOfWork,
        e: DomainEventPublisher,
        c: Clock,
      ) => new AdminSale(s, f, u, e, c),
    },
    {
      provide: ReleaseSeat,
      inject: [SEAT_REPOSITORY, ...COMMON],
      useFactory: (s: SeatRepository, u: UnitOfWork, e: DomainEventPublisher, c: Clock) =>
        new ReleaseSeat(s, u, e, c),
    },
    {
      provide: ConfirmBooking,
      inject: [
        SEAT_REPOSITORY,
        BOOKING_REPOSITORY,
        FLIGHT_GATE,
        PAYMENT_GATEWAY,
        IDEMPOTENCY_STORE,
        ...COMMON,
      ],
      useFactory: (
        s: SeatRepository,
        b: BookingRepository,
        f: FlightGate,
        p: PaymentGateway,
        i: IdempotencyStore,
        u: UnitOfWork,
        e: DomainEventPublisher,
        c: Clock,
      ) => new ConfirmBooking(s, b, f, p, i, u, e, c, randomBytes),
    },
    {
      provide: GetSeatMap,
      inject: [SEAT_REPOSITORY, CLOCK],
      useFactory: (s: SeatRepository, c: Clock) => new GetSeatMap(s, c),
    },
    {
      provide: GetOccupancy,
      inject: [SEAT_REPOSITORY, CLOCK],
      useFactory: (s: SeatRepository, c: Clock) => new GetOccupancy(s, c),
    },
  ],
})
export class ReservationsModule {}
