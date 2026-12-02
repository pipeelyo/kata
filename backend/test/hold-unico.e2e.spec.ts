// Un pasajero tiene como máximo un asiento bloqueado (T-07).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HoldSeat } from '../src/modules/reservations/application/hold-seat.js';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('un bloqueo por pasajero', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => {
    t = await startApp(12);
  });
  afterAll(() => t.stop());

  const hold = (seatId: string, userId: string) => t.app.get(HoldSeat).execute({ seatId, userId });
  const heldBy = async (userId: string) =>
    (await t.db.seat.findMany({ where: { heldBy: userId, status: 'HELD' } })).map((s) => s.id);

  it('al elegir otro asiento libera el anterior y lo avisa', async () => {
    const user = randomUUID();
    const [a, b] = [t.seats[0]!, t.seats[1]!];
    await hold(a, user);
    expect((await hold(b, user)).ok).toBe(true);
    expect(await heldBy(user)).toEqual([b]);
    const released = await t.db.outboxEvent.count({
      where: { aggregateId: a, type: 'SeatReleased' },
    });
    expect(released).toBe(1);
  });

  it('si el nuevo está tomado, conserva el anterior', async () => {
    const [me, other] = [randomUUID(), randomUUID()];
    const [mine, taken] = [t.seats[2]!, t.seats[3]!];
    await hold(mine, me);
    await hold(taken, other);
    expect((await hold(taken, me)).ok).toBe(false);
    expect(await heldBy(me)).toEqual([mine]);
  });

  it('dos solicitudes simultáneas por asientos distintos dejan un solo bloqueo', async () => {
    for (let i = 4; i < 12; i += 2) {
      const user = randomUUID();
      const results = await Promise.all([hold(t.seats[i]!, user), hold(t.seats[i + 1]!, user)]);
      expect(results.some((r) => r.ok)).toBe(true);
      expect(await heldBy(user)).toHaveLength(1);
    }
  });
});
