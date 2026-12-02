import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '../../../platform/database/transaction-host.js';
import type { SeatRecord, SeatRepository } from '../application/ports.js';

@Injectable()
export class PrismaSeatRepository implements SeatRepository {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  findById(id: string): Promise<SeatRecord | null> {
    return this.tx.client.seat.findUnique({ where: { id } });
  }

  listByFlight(flightId: string): Promise<SeatRecord[]> {
    return this.tx.client.seat.findMany({
      where: { flightId },
      orderBy: [{ row: 'asc' }, { label: 'asc' }],
    });
  }

  async tryHold(seatId: string, holder: string | null, until: Date, now: Date): Promise<boolean> {
    try {
      const count = await this.tx.client.$executeRaw`
        UPDATE reservations.seats
        SET status = 'HELD', held_by = ${holder}::uuid, held_until = ${until}
        WHERE id = ${seatId}::uuid
          AND (status = 'AVAILABLE' OR (status = 'HELD' AND held_until <= ${now}))`;
      return count === 1;
    } catch (e) {
      // El mismo pasajero pidiendo dos a la vez (índice único) o un cruce entre dos que se
      // intercambian asientos (interbloqueo): pierde esta solicitud y la transacción se revierte.
      if (/seats_one_hold_per_user|23505|40P01|deadlock/i.test(String(e))) return false;
      throw e;
    }
  }

  releaseOthers(userId: string, keepSeatId: string) {
    return this.tx.client.$queryRaw<{ id: string; flightId: string }[]>`
      UPDATE reservations.seats
      SET status = 'AVAILABLE', held_by = NULL, held_until = NULL
      WHERE status = 'HELD' AND held_by = ${userId}::uuid AND id <> ${keepSeatId}::uuid
      RETURNING id, flight_id AS "flightId"`;
  }

  async release(seatId: string, holder: string | null): Promise<boolean> {
    const { count } = await this.tx.client.seat.updateMany({
      where: { id: seatId, status: 'HELD', ...(holder && { heldBy: holder }) },
      data: { status: 'AVAILABLE', heldBy: null, heldUntil: null },
    });
    return count === 1;
  }

  async sell(seatId: string): Promise<boolean> {
    const { count } = await this.tx.client.seat.updateMany({
      where: { id: seatId, status: { not: 'BOOKED' } },
      data: { status: 'BOOKED', heldBy: null, heldUntil: null },
    });
    return count === 1;
  }

  async unsell(seatId: string): Promise<boolean> {
    const { count } = await this.tx.client.seat.updateMany({
      where: { id: seatId, status: 'BOOKED', bookings: { none: {} } },
      data: { status: 'AVAILABLE', heldBy: null },
    });
    return count === 1;
  }

  async tryBook(seatId: string, userId: string, now: Date): Promise<boolean> {
    const count = await this.tx.client.$executeRaw`
      UPDATE reservations.seats
      SET status = 'BOOKED', held_until = NULL
      WHERE id = ${seatId}::uuid AND status = 'HELD'
        AND held_by = ${userId}::uuid AND held_until > ${now}`;
    return count === 1;
  }
}
