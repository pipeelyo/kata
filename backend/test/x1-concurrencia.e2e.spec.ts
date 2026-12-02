// Experimento X-1 (escenario C-1): muchos pasajeros distintos piden el mismo asiento a la vez.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HoldSeat } from '../src/modules/reservations/application/hold-seat.js';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('X-1 concurrencia de bloqueo', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => {
    t = await startApp(10);
  });
  afterAll(() => t.stop());

  it('20 pasajeros por asiento, en 10 asientos: un ganador cada vez y un solo titular', async () => {
    const hold = t.app.get(HoldSeat);
    for (const seatId of t.seats) {
      const users = Array.from({ length: 20 }, () => randomUUID());
      const results = await Promise.all(users.map((userId) => hold.execute({ seatId, userId })));
      const winners = users.filter((_, i) => results[i]!.ok);
      expect(winners).toHaveLength(1);
      const seat = await t.db.seat.findUniqueOrThrow({ where: { id: seatId } });
      expect(seat).toMatchObject({ status: 'HELD', heldBy: winners[0] });
    }
  });
});
