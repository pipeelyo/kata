// Contra Postgres real: se omite si no hay TEST_DATABASE_URL (ver README).
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaService } from '../src/platform/database/prisma.service.js';

const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)('reservas (e2e con Postgres)', () => {
  let app: INestApplication;
  const flightId = randomUUID();
  const seats = [randomUUID(), randomUUID(), randomUUID()] as const;
  let db: PrismaService;

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: url,
      DB_POOL_MAX: '10',
      AUTH_MODE: 'local',
      LOCAL_AUTH_PASSWORD: randomUUID(),
      RATE_LIMIT_PER_MIN: '1000',
    });
    const { AppModule } = await import('../src/app.module.js');
    const { setupApp } = await import('../src/setup.js');
    const { PrismaService } = await import('../src/platform/database/prisma.service.js');
    app = (
      await Test.createTestingModule({ imports: [AppModule] }).compile()
    ).createNestApplication({ logger: false });
    setupApp(app);
    await app.listen(0);
    db = app.get(PrismaService);
    const departsAt = new Date(Date.now() + 86_400_000);
    await db.flight.create({
      data: {
        id: flightId,
        code: 'TEST',
        origin: 'ZZA',
        destination: 'ZZB',
        departsAt,
        arrivesAt: departsAt,
        fares: { create: { id: randomUUID(), cabin: 'economy', amount: 100, currency: 'COP' } },
      },
    });
    await db.seat.createMany({
      data: seats.map((id, i) => ({ id, flightId, label: `1${'ABC'[i]}`, row: 1 })),
    });
  });

  afterAll(async () => {
    await db.booking.deleteMany({ where: { flightId } });
    await db.seat.deleteMany({ where: { flightId } });
    await db.fare.deleteMany({ where: { flightId } });
    await db.flight.delete({ where: { id: flightId } });
    await app.close();
  });

  const login = async (email: string) => {
    const agent = request.agent(app.getHttpServer());
    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    await agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf)
      .send({ email, password: process.env.LOCAL_AUTH_PASSWORD })
      .expect(200);
    const post = (path: string) => agent.post(path).set('x-csrf-token', csrf);
    return { agent, post, csrf };
  };
  const body = (seatId: string) => ({
    passengers: [{ seatId, passengerName: 'Ana' }],
    paymentToken: 'tok_ok',
  });

  it('20 solicitudes simultáneas sobre el mismo asiento: exactamente un 200 y 19 409', async () => {
    const users = [await login('ana@local.test'), await login('beto@local.test')];
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => users[i % 2]!.post(`/api/seats/${seats[0]}/hold`)),
    );
    const codes = results.map((r) => r.status);
    expect(codes.filter((c) => c === 200)).toHaveLength(1);
    expect(codes.filter((c) => c === 409)).toHaveLength(19);
  });

  it('idempotencia: reintentos simultáneos crean una sola reserva', async () => {
    const ana = await login('ana@local.test');
    await ana.post(`/api/seats/${seats[1]}/hold`).expect(200);
    const key = randomUUID();
    const send = () => ana.post('/api/bookings').set('idempotency-key', key).send(body(seats[1]));
    // Simultáneos: uno reserva; los demás ven "en curso" (409) o la respuesta guardada (201).
    const results = await Promise.all([send(), send(), send()]);
    expect(results.every((r) => r.status === 201 || r.status === 409)).toBe(true);
    const done = results.filter((r) => r.status === 201);
    expect(done.length).toBeGreaterThan(0);
    for (const r of done) expect(r.body).toEqual(done[0]!.body);
    expect(await db.booking.count({ where: { seatId: seats[1] } })).toBe(1);
    await ana.post('/api/bookings').set('idempotency-key', key).send(body(seats[2])).expect(422);
    await ana.post('/api/bookings').send(body(seats[1])).expect(400);
  });

  it(
    'no confirma un bloqueo ajeno ni vencido; pg_cron lo libera',
    { timeout: 20_000 },
    async () => {
      const ana = await login('ana@local.test');
      const beto = await login('beto@local.test');
      await ana.post(`/api/seats/${seats[2]}/hold`).expect(200);
      const book = (u: typeof ana) =>
        u.post('/api/bookings').set('idempotency-key', randomUUID()).send(body(seats[2]));
      await book(beto).expect(409);
      await db.seat.update({ where: { id: seats[2] }, data: { heldUntil: new Date(0) } });
      await book(ana).expect(409);
      await expect
        .poll(async () => (await db.seat.findUniqueOrThrow({ where: { id: seats[2] } })).status, {
          timeout: 10_000,
        })
        .toBe('AVAILABLE');
      const occ = await ana.agent.get(`/api/flights/${flightId}/occupancy`).expect(200);
      expect(occ.body).toMatchObject({ booked: 1 });
      expect(occ.body.available + occ.body.held).toBe(2);
    },
  );

  it('vuelo cancelado (solo ADMIN): ya no se puede bloquear', async () => {
    const admin = await login('admin@local.test');
    const ana = await login('ana@local.test');
    const patch = (u: typeof ana) =>
      u.agent
        .patch(`/api/flights/${flightId}/status`)
        .set('x-csrf-token', u.csrf)
        .send({ status: 'CANCELLED' });
    await patch(ana).expect(403);
    await patch(admin).expect(200);
    await ana.post(`/api/seats/${seats[2]}/hold`).expect(409);
  });
});
