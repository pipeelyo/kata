import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '../../../platform/database/transaction-host.js';
import type { BookingRecord, BookingRepository, PaymentGateway } from '../application/ports.js';

@Injectable()
export class PrismaBookingRepository implements BookingRepository {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  async insert(booking: BookingRecord): Promise<void> {
    await this.tx.client.booking.create({ data: booking });
  }
}

/** Pago ficticio: no cobra nada. `tok_declined` permite probar el rechazo. */
@Injectable()
export class FakePaymentGateway implements PaymentGateway {
  async charge({ token }: { token: string }) {
    return token === 'tok_declined' ? null : { reference: `fake_${randomUUID()}` };
  }
}
