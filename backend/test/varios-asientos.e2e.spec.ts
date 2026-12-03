// Hasta 6 asientos de un mismo vuelo, comprados en un solo pago (T-07).
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConfirmBooking } from '../src/modules/reservations/application/confirm-booking.js';
import { HoldSeat } from '../src/modules/reservations/application/hold-seat.js';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('varios asientos por compra', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  let other: Awaited<ReturnType<typeof startApp>>;
  let password: string;
  beforeAll(async () => {
    t = await startApp(24);
    // La configuración se leyó en el primer arranque: el segundo cambia la variable, no la clave.
    password = process.env.LOCAL_AUTH_PASSWORD!;
    other = await startApp(1);
  });
  afterAll(async () => {
    await other.stop();
    await t.stop();
  });

  const hold = (seatId: string, userId: string) => t.app.get(HoldSeat).execute({ seatId, userId });
  const heldBy = async (userId: string) =>
    (await t.db.seat.findMany({ where: { heldBy: userId, status: 'HELD' } })).map((s) => s.id);
  const confirm = (userId: string, seatIds: string[], paymentToken = 'tok_ok') =>
    t.app.get(ConfirmBooking).execute({
      userId,
      passengers: seatIds.map((seatId, i) => ({ seatId, passengerName: `Pasajero ${i}` })),
      paymentToken,
      idempotencyKey: randomUUID(),
      requestHash: 'h',
    });

  it('acepta 6 y rechaza el séptimo sin perder los anteriores', async () => {
    const user = randomUUID();
    for (const seat of t.seats.slice(0, 6)) expect((await hold(seat, user)).ok).toBe(true);
    expect(await hold(t.seats[6]!, user)).toMatchObject({ ok: false });
    expect(await heldBy(user)).toHaveLength(6);
  });

  it('muchas solicitudes simultáneas del mismo pasajero no pasan de 6', async () => {
    const user = randomUUID();
    await Promise.all(t.seats.slice(7, 17).map((seat) => hold(seat, user)));
    expect(await heldBy(user)).toHaveLength(6);
  });

  it('elegir en otro vuelo libera los anteriores y lo avisa', async () => {
    const user = randomUUID();
    const seat = t.seats[17]!;
    await hold(seat, user);
    expect((await hold(other.seats[0]!, user)).ok).toBe(true);
    expect(await heldBy(user)).toEqual([other.seats[0]]);
    expect(
      await t.db.outboxEvent.count({ where: { aggregateId: seat, type: 'SeatReleased' } }),
    ).toBe(1);
  });

  it('cobra el total y deja una reserva con su código y pasajero por asiento', async () => {
    const user = randomUUID();
    const seats = t.seats.slice(18, 21);
    for (const seat of seats) await hold(seat, user);
    const result = await confirm(user, seats);
    expect(result.ok && result.value.total).toBe(300);
    const rows = await t.db.booking.findMany({ where: { userId: user } });
    expect(new Set(rows.map((r) => r.code)).size).toBe(3);
    expect(rows.map((r) => r.passengerName).sort()).toEqual([
      'Pasajero 0',
      'Pasajero 1',
      'Pasajero 2',
    ]);
  });

  it('todo o nada: un bloqueo ajeno o el pago rechazado no reservan ninguno', async () => {
    const user = randomUUID();
    const [mine, theirs] = [t.seats[21]!, t.seats[22]!];
    await hold(mine, user);
    await hold(theirs, randomUUID());
    expect(await confirm(user, [mine, theirs])).toMatchObject({ ok: false });
    expect(await confirm(user, [mine], 'tok_declined')).toMatchObject({ ok: false });
    expect(await confirm(user, [mine, other.seats[0]!])).toMatchObject({ ok: false });
    expect(await t.db.booking.count({ where: { userId: user } })).toBe(0);
    expect(await heldBy(user)).toEqual([mine]);
  });

  it('la API valida la lista: vacía, repetida o con más de 6 es 400', async () => {
    const agent = request.agent(t.app.getHttpServer());
    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const post = (path: string) => agent.post(path).set('x-csrf-token', csrf);
    await post('/api/auth/login').send({ email: 'ana@local.test', password }).expect(200);
    const one = { seatId: t.seats[23], passengerName: 'Ana' };
    const many = Array.from({ length: 7 }, () => ({ seatId: randomUUID(), passengerName: 'Ana' }));
    for (const passengers of [[], [one, one], many, [{ ...one, passengerName: 'A' }], 'x']) {
      await post('/api/bookings')
        .set('idempotency-key', randomUUID())
        .send({ passengers, paymentToken: 'tok_ok' })
        .expect(400);
    }
  });
});
