// HU1: búsqueda por origen, destino y fecha, y el cambio de estado que llega por el stream (T-13).
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OutboxPoller } from '../src/platform/events/outbox-poller.js';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('HU1 vuelos', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => {
    t = await startApp(1);
  });
  afterAll(() => t.stop());

  const session = async (email: string) => {
    const agent = request.agent(t.app.getHttpServer());
    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const login = await agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf)
      .send({ email, password: process.env.LOCAL_AUTH_PASSWORD })
      .expect(200);
    const cookies = ([login.headers['set-cookie']].flat() as string[])
      .map((c) => c.split(';')[0])
      .join('; ');
    return { agent, csrf, cookies };
  };

  it('filtra por origen, destino y fecha', async () => {
    const { agent } = await session('ana@local.test');
    const flight = await t.db.flight.findUniqueOrThrow({ where: { id: t.flightId } });
    const date = flight.departsAt.toISOString().slice(0, 10);
    const found = async (origin: string, destination: string, day: string) =>
      (
        await agent
          .get(`/api/flights?origin=${origin}&destination=${destination}&date=${day}`)
          .expect(200)
      ).body.some((f: { id: string }) => f.id === t.flightId);

    expect(await found('ZZC', 'ZZD', date)).toBe(true);
    expect(await found('ZZD', 'ZZC', date)).toBe(false);
    expect(await found('ZZC', 'ZZD', '2001-01-01')).toBe(false);
  });

  it('sin sesión se ven vuelos, ocupación y el canal; las sillas no', async () => {
    const flight = await t.db.flight.findUniqueOrThrow({ where: { id: t.flightId } });
    const date = flight.departsAt.toISOString().slice(0, 10);
    const anon = () => request(t.app.getHttpServer());
    await anon().get(`/api/flights?origin=ZZC&destination=ZZD&date=${date}`).expect(200);
    await anon().get(`/api/flights/${t.flightId}/occupancy`).expect(200);
    await anon().get(`/api/flights/${t.flightId}/seats`).expect(401);

    const { port } = t.app.getHttpServer().address() as AddressInfo;
    const abort = new AbortController();
    const stream = await fetch(`http://127.0.0.1:${port}/api/events/stream`, {
      signal: abort.signal,
    });
    expect(stream.status).toBe(200);
    // El canal de la lista trae también los eventos de sillas, para las cantidades.
    const ana = await session('ana@local.test');
    const hold = () => ana.agent.post(`/api/seats/${t.seats[0]}/hold`);
    await hold().set('x-csrf-token', ana.csrf).expect(200);
    const poller = t.app.get(OutboxPoller);
    while ((await poller.drainOnce()) > 0);
    const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
    let received = '';
    while (!received.includes(t.seats[0]!)) received += (await reader.read()).value ?? '';
    expect(received).toContain('"type":"SeatHeld"');
    await ana.agent
      .delete(`/api/seats/${t.seats[0]}/hold`)
      .set('x-csrf-token', ana.csrf)
      .expect(204);
    abort.abort();
  });

  it('solo ADMIN cambia el estado y el stream entrega FlightStatusChanged', async () => {
    const ana = await session('ana@local.test');
    const admin = await session('admin@local.test');
    const patch = (u: typeof ana) =>
      u.agent
        .patch(`/api/flights/${t.flightId}/status`)
        .set('x-csrf-token', u.csrf)
        .send({ status: 'DELAYED' });

    const { port } = t.app.getHttpServer().address() as AddressInfo;
    const abort = new AbortController();
    const stream = await fetch(`http://127.0.0.1:${port}/api/events/stream`, {
      headers: { cookie: ana.cookies, 'x-request-id': randomUUID() },
      signal: abort.signal,
    });
    expect(stream.headers.get('content-type')).toContain('text/event-stream');

    await patch(ana).expect(403);
    await patch(admin).expect(200);
    const poller = t.app.get(OutboxPoller);
    while ((await poller.drainOnce()) > 0);

    const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
    let received = '';
    while (!received.includes(t.flightId)) received += (await reader.read()).value ?? '';
    abort.abort();
    expect(received).toContain('"type":"FlightStatusChanged"');
    expect(received).toContain('"status":"DELAYED"');
  }, 15_000);
});
