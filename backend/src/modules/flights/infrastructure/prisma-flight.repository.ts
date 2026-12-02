import { Inject, Injectable } from '@nestjs/common';
import { TransactionHost } from '../../../platform/database/transaction-host.js';
import type { FlightRepository, FlightSearch, FlightView } from '../application/ports.js';
import type { FlightStatus } from '../domain/flight.js';

@Injectable()
export class PrismaFlightRepository implements FlightRepository {
  constructor(@Inject(TransactionHost) private readonly tx: TransactionHost) {}

  async search({ origin, destination, date }: FlightSearch): Promise<FlightView[]> {
    const from = new Date(`${date}T00:00:00.000Z`);
    const rows = await this.tx.client.flight.findMany({
      where: {
        origin,
        destination,
        departsAt: { gte: from, lt: new Date(from.getTime() + 86_400_000) },
      },
      include: { fares: { orderBy: { amount: 'asc' }, take: 1 } },
      orderBy: { departsAt: 'asc' },
      take: 100,
    });
    return rows.map(({ fares, ...f }) => ({
      id: f.id,
      code: f.code,
      origin: f.origin,
      destination: f.destination,
      departsAt: f.departsAt,
      arrivesAt: f.arrivesAt,
      status: f.status,
      price: Number(fares[0]?.amount ?? 0),
      currency: fares[0]?.currency ?? 'COP',
    }));
  }

  async lockForShare(id: string) {
    const rows = await this.tx.client.$queryRaw<{ status: FlightStatus }[]>`
      SELECT status FROM flights.flights WHERE id = ${id}::uuid FOR SHARE`;
    if (!rows[0]) return null;
    const fare = await this.tx.client.fare.findFirst({
      where: { flightId: id },
      orderBy: { amount: 'asc' },
    });
    return {
      status: rows[0].status,
      price: Number(fare?.amount ?? 0),
      currency: fare?.currency ?? 'COP',
    };
  }

  async lockForUpdate(id: string) {
    const rows = await this.tx.client.$queryRaw<{ status: FlightStatus }[]>`
      SELECT status FROM flights.flights WHERE id = ${id}::uuid FOR UPDATE`;
    return rows[0] ?? null;
  }

  async setStatus(id: string, status: FlightStatus): Promise<void> {
    await this.tx.client.flight.update({ where: { id }, data: { status } });
  }
}
