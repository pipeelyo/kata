import {
  type Clock,
  ConflictError,
  DomainError,
  type DomainEventPublisher,
  err,
  type IdempotencyStore,
  newId,
  NotFoundError,
  ok,
  type Result,
  type UnitOfWork,
} from '../../../shared-kernel/index.js';
import { bookingCode } from '../domain/booking-code.js';
import type {
  BookingRepository,
  FlightGate,
  PaymentGateway,
  RandomBytes,
  SeatRepository,
} from './ports.js';
import { seatEvent } from './seat-events.js';

export interface ConfirmBookingCommand {
  userId: string;
  seatId: string;
  passengerName: string;
  paymentToken: string;
  idempotencyKey: string;
  /** Huella del pedido: detecta la misma clave usada para otra cosa. */
  requestHash: string;
}
export interface BookingDto {
  id: string;
  code: string;
  flightId: string;
  seatId: string;
  seatLabel: string;
  passengerName: string;
  amount: number;
  currency: string;
  createdAt: string;
}

export class ConfirmBooking {
  constructor(
    private readonly seats: SeatRepository,
    private readonly bookings: BookingRepository,
    private readonly flights: FlightGate,
    private readonly payments: PaymentGateway,
    private readonly idempotency: IdempotencyStore,
    private readonly uow: UnitOfWork,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
    private readonly random: RandomBytes,
  ) {}

  execute(cmd: ConfirmBookingCommand): Promise<Result<BookingDto, DomainError>> {
    const scope = `POST /bookings:${cmd.userId}`;
    // Todo en una transacción: si algo devuelve error, no queda ni la clave.
    return this.uow.run<BookingDto, DomainError>(async () => {
      const claim = await this.idempotency.claim(scope, cmd.idempotencyKey, cmd.requestHash);
      if (claim === 'in_progress') {
        return err(new ConflictError('La solicitud sigue en curso; reintenta en un momento'));
      }
      if (claim === 'mismatch') {
        return err(
          new DomainError('IDEMPOTENCY_MISMATCH', 'La clave ya se usó para un pedido distinto'),
        );
      }
      if (claim !== 'new') return ok(claim.body as BookingDto);

      const seat = await this.seats.findById(cmd.seatId);
      if (!seat) return err(new NotFoundError('Asiento no encontrado'));
      const flight = await this.flights.lockForSale(seat.flightId);
      if (!flight?.sellable) return err(new ConflictError('El vuelo no está a la venta'));

      const now = this.clock.now();
      if (!(await this.seats.tryBook(seat.id, cmd.userId, now))) {
        return err(new ConflictError('El bloqueo venció o no es tuyo'));
      }
      // shortcut: el pago ficticio es inmediato; una pasarela real no debe llamarse con la transacción abierta.
      const payment = await this.payments.charge({
        token: cmd.paymentToken,
        amount: flight.price,
        currency: flight.currency,
      });
      if (!payment) return err(new DomainError('PAYMENT_DECLINED', 'Pago rechazado'));

      const record = {
        id: newId<'Booking'>(),
        code: bookingCode(this.random(8)),
        flightId: seat.flightId,
        seatId: seat.id,
        userId: cmd.userId,
        idempotencyKey: cmd.idempotencyKey,
        passengerName: cmd.passengerName,
        paymentRef: payment.reference,
        amount: flight.price,
        currency: flight.currency,
        createdAt: now,
      };
      await this.bookings.insert(record);
      await this.events.publish([
        seatEvent('SeatBooked', {
          seatId: seat.id,
          flightId: seat.flightId,
          actorId: cmd.userId,
          at: now,
        }),
      ]);
      const dto: BookingDto = {
        id: record.id,
        code: record.code,
        flightId: record.flightId,
        seatId: record.seatId,
        seatLabel: seat.label,
        passengerName: record.passengerName,
        amount: record.amount,
        currency: record.currency,
        createdAt: now.toISOString(),
      };
      await this.idempotency.save(scope, cmd.idempotencyKey, { status: 201, body: dto });
      return ok(dto);
    });
  }
}
