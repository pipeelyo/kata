// pg_cron libera los bloqueos vencidos y deja evento y auditoría (T-08, S-2).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('expiración de bloqueos', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => {
    t = await startApp(2);
  });
  afterAll(() => t.stop());

  it('libera el vencido en ≤ 10 s, con una fila en outbox y otra en auditoría', async () => {
    const [expired, alive] = [t.seats[0]!, t.seats[1]!];
    const hold = (id: string, until: Date) =>
      t.db.seat.update({
        where: { id },
        data: { status: 'HELD', heldBy: randomUUID(), heldUntil: until },
      });
    await hold(expired, new Date(Date.now() - 1000));
    await hold(alive, new Date(Date.now() + 60_000));
    const status = async (id: string) =>
      (await t.db.seat.findUniqueOrThrow({ where: { id } })).status;

    await expect.poll(() => status(expired), { timeout: 10_000 }).toBe('AVAILABLE');
    expect(await status(alive)).toBe('HELD');

    const events = await t.db.outboxEvent.findMany({ where: { aggregateId: expired } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'SeatReleased',
      aggregateType: 'seat',
      payload: { before: null, after: { flightId: t.flightId, seatId: expired } },
    });
    const audit = await t.db.auditEvent.findMany({ where: { entityId: expired } });
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({ id: events[0]!.id, action: 'SeatReleased', actorId: null });
  }, 20_000);
});
