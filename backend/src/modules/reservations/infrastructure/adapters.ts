import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '../../../platform/database/transaction-host.js';
import { FLIGHT_REPOSITORY, type FlightRepository, isSellable } from '../../flights/index.js';
import type {
  BookingRecord,
  BookingRepository,
  FlightGate,
  PaymentGateway,
} from '../application/ports.js';

@Injectable()
export class PrismaBookingRepository implements BookingRepository {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  async insert(booking: BookingRecord): Promise<void> {
    await this.tx.client.booking.create({ data: booking });
  }
}

/** Adaptador sobre la API pública del módulo flights (comparte la transacción en curso). */
@Injectable()
export class FlightsModuleGate implements FlightGate {
  constructor(@Inject(FLIGHT_REPOSITORY) private readonly flights: FlightRepository) {}

  async lockForSale(flightId: string) {
    const f = await this.flights.lockForShare(flightId);
    return f && { sellable: isSellable(f.status), price: f.price, currency: f.currency };
  }
}

/** Pago ficticio: no cobra nada. `tok_declined` permite probar el rechazo. */
@Injectable()
export class FakePaymentGateway implements PaymentGateway {
  async charge({ token }: { token: string }) {
    return token === 'tok_declined' ? null : { reference: `fake_${randomUUID()}` };
  }
}
