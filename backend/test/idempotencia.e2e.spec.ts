// POST /bookings: la tabla de respuestas de la constitución, principio 4 (T-10).
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../src/modules/reservations/application/ports.js';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('idempotencia de la reserva', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => {
    t = await startApp(2);
  });
  afterAll(() => t.stop());

  it('201, 409 en curso, 201 repetido, 422 pedido distinto y 400 sin encabezado', async () => {
    const agent = request.agent(t.app.getHttpServer());
    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const post = (path: string) => agent.post(path).set('x-csrf-token', csrf);
    await post('/api/auth/login')
      .send({ email: 'beto@local.test', password: process.env.LOCAL_AUTH_PASSWORD })
      .expect(200);
    await post(`/api/seats/${t.seats[0]}/hold`).expect(200);

    // El primer pago se queda esperando: así la primera solicitud sigue "en curso".
    let finishPayment!: () => void;
    const paying = new Promise<void>((resolve) => (finishPayment = resolve));
    const gateway = t.app.get<PaymentGateway>(PAYMENT_GATEWAY, { strict: false });
    const charge = vi.spyOn(gateway, 'charge').mockImplementation(async () => {
      await paying;
      return { reference: 'prueba' };
    });

    const key = randomUUID();
    const as = (passengerName: string) => ({
      passengers: [{ seatId: t.seats[0], passengerName }],
      paymentToken: 'tok_ok',
    });
    const body = as('Beto');
    const send = (payload = body) =>
      post('/api/bookings').set('idempotency-key', key).send(payload);

    const first = send().then((r) => r);
    await vi.waitFor(() => expect(charge).toHaveBeenCalled());
    const during = await send().timeout(3000);
    finishPayment();
    const done = await first;

    expect(during.status).toBe(409);
    expect(done.status).toBe(201);
    const again = await send().expect(201);
    expect(again.body).toEqual(done.body);
    await send(as('Otro')).expect(422);
    await post('/api/bookings').send(body).expect(400);
    expect(charge).toHaveBeenCalledTimes(1);
    expect(await t.db.booking.count({ where: { seatId: t.seats[0] } })).toBe(1);
  }, 20_000);
});
