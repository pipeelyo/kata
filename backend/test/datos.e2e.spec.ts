// Bordes de los repositorios y de los endpoints que solo se pueden comprobar contra la base real.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AUDIT_USE_CASES, type AuditUseCases } from '../src/modules/audit/audit.tokens.js';
import { SearchFlights } from '../src/modules/flights/application/use-cases.js';
import { ChangeFlightStatus } from '../src/modules/flights/application/use-cases.js';
import {
  FLIGHT_REPOSITORY,
  type FlightRepository,
} from '../src/modules/flights/application/ports.js';
import {
  PROFILE_QUERIES,
  PROFILE_REPOSITORY,
  type ProfileQueries,
  type ProfileRepository,
} from '../src/modules/identity/application/ports.js';
import { Profile, type ProfileId } from '../src/modules/identity/domain/profile.js';
import { ProfileRoleResolver } from '../src/modules/identity/infrastructure/profile-role-resolver.js';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('datos: bordes contra Postgres', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  const profileId = randomUUID() as ProfileId;
  const entityId = randomUUID();

  beforeAll(async () => {
    t = await startApp(3);
  });
  afterAll(async () => {
    await t.db.profile.deleteMany({ where: { id: profileId } });
    await t.stop();
  });

  const login = async (email: string) => {
    const agent = request.agent(t.app.getHttpServer());
    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    await agent
      .post('/api/auth/login')
      .set('x-csrf-token', csrf)
      .send({ email, password: process.env.LOCAL_AUTH_PASSWORD })
      .expect(200);
    return {
      agent,
      post: (p: string) => agent.post(p).set('x-csrf-token', csrf),
      del: (p: string) => agent.delete(p).set('x-csrf-token', csrf),
    };
  };

  it('perfiles: alta, repetido, cambio, lectura, paginación y rol', async () => {
    const repo = t.app.get<ProfileRepository>(PROFILE_REPOSITORY);
    const queries = t.app.get<ProfileQueries>(PROFILE_QUERIES);
    expect(await repo.findById(profileId)).toBeNull();
    const created = Profile.create(
      { id: profileId, email: `${profileId}@cobertura.test` },
      new Date(),
    );
    if (!created.ok) throw new Error('perfil inválido');
    expect(await repo.add(created.value)).toBe(true);
    expect(await repo.add(created.value)).toBe(false);
    const found = (await repo.findById(profileId))!;
    found.rename('Nombre', profileId, new Date());
    await repo.save(found);
    expect((await queries.getById(profileId))?.displayName).toBe('Nombre');
    expect(await repo.countAdminsForUpdate()).toBeGreaterThanOrEqual(1);

    const first = await queries.list({ limit: 1 });
    expect(first.items).toHaveLength(1);
    const next = await queries.list({ limit: 100, after: first.nextCursor! });
    expect(next.items.some((p) => p.id === first.items[0]!.id)).toBe(false);
    expect(next.nextCursor).toBeNull();

    const roles = new ProfileRoleResolver(queries);
    expect(await roles.rolesFor(profileId)).toEqual(['USER']);
    expect(await roles.rolesFor(randomUUID())).toEqual([]);
  });

  it('registro en modo local: crea la cuenta, entra, guarda el nombre y no la repite', async () => {
    const agent = request.agent(t.app.getHttpServer());
    const token = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const email = `${randomUUID()}@cobertura.test`;
    const password = `Aa1-${randomUUID()}`;
    const post = (path: string) => agent.post(path).set('x-csrf-token', token);

    const { body } = await post('/api/auth/register').send({ email, password }).expect(200);
    try {
      await post('/api/identity/profiles/me').expect(200);
      const named = await agent
        .patch('/api/identity/profiles/me')
        .set('x-csrf-token', token)
        .send({ displayName: 'Persona Nueva' })
        .expect(200);
      expect(named.body).toBeDefined();
      expect((await agent.get('/api/identity/profiles/me').expect(200)).body).toMatchObject({
        email,
        displayName: 'Persona Nueva',
        role: 'USER',
      });
      await post('/api/auth/register').send({ email, password }).expect(422);
      await post('/api/auth/login').send({ email, password }).expect(200);
    } finally {
      await t.db.profile.deleteMany({ where: { id: body.user.id } });
    }
  });

  it('un admin libera el bloqueo de otra persona; nadie más puede, y no anula ventas', async () => {
    // Pasajero propio: así otros archivos no le quitan el bloqueo.
    const agent = request.agent(t.app.getHttpServer());
    const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
    const password = `Aa1-${randomUUID()}`;
    const { body } = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrf)
      .send({ email: `${randomUUID()}@cobertura.test`, password })
      .expect(200);
    const admin = await login('admin@local.test');
    const seat = t.seats[1]!;
    const mine = () => t.db.seat.findUniqueOrThrow({ where: { id: seat } });

    await agent.post(`/api/seats/${seat}/hold`).set('x-csrf-token', csrf).expect(200);
    await agent.delete(`/api/seats/${seat}/admin-hold`).set('x-csrf-token', csrf).expect(403);
    expect((await mine()).heldBy).toBe(body.user.id);
    await admin.del(`/api/seats/${seat}/admin-hold`).expect(204);
    expect(await mine()).toMatchObject({ status: 'AVAILABLE', heldBy: null });
    await admin.del(`/api/seats/${seat}/admin-hold`).expect(409);
    await admin.del(`/api/seats/${randomUUID()}/admin-hold`).expect(404);

    // Retención de administración: sin pasajero, nadie más la toma ni la confirma.
    await agent.post(`/api/seats/${seat}/admin-hold`).set('x-csrf-token', csrf).expect(403);
    await admin.post(`/api/seats/${seat}/admin-hold`).expect(200);
    expect(await mine()).toMatchObject({ status: 'HELD', heldBy: null });
    await agent.post(`/api/seats/${seat}/hold`).set('x-csrf-token', csrf).expect(409);
    await agent
      .post('/api/bookings')
      .set('x-csrf-token', csrf)
      .set('idempotency-key', randomUUID())
      .send({ passengers: [{ seatId: seat, passengerName: 'Ana' }], paymentToken: 'tok_ok' })
      .expect(409);
    // Retener varias a la vez es posible: el tope de 6 es solo por pasajero.
    await admin.post(`/api/seats/${t.seats[2]}/admin-hold`).expect(200);
    await admin.del(`/api/seats/${t.seats[2]}/admin-hold`).expect(204);
    await admin.del(`/api/seats/${seat}/admin-hold`).expect(204);

    await t.db.seat.update({ where: { id: seat }, data: { status: 'BOOKED' } });
    await admin.post(`/api/seats/${seat}/admin-hold`).expect(409);
    await admin.del(`/api/seats/${seat}/admin-hold`).expect(409);
    expect((await mine()).status).toBe('BOOKED');
    await t.db.seat.update({ where: { id: seat }, data: { status: 'AVAILABLE' } });

    // Venta manual: sin reserva, reversible y solo para administración.
    await agent.post(`/api/seats/${seat}/admin-sale`).set('x-csrf-token', csrf).expect(403);
    await agent.delete(`/api/seats/${seat}/admin-sale`).set('x-csrf-token', csrf).expect(403);
    await admin.del(`/api/seats/${seat}/admin-sale`).expect(409);
    await admin.post(`/api/seats/${seat}/admin-hold`).expect(200);
    await admin.post(`/api/seats/${seat}/admin-sale`).expect(204);
    expect(await mine()).toMatchObject({ status: 'BOOKED', heldBy: null, heldUntil: null });
    await admin.post(`/api/seats/${seat}/admin-sale`).expect(409);
    await admin.del(`/api/seats/${seat}/admin-sale`).expect(204);
    expect((await mine()).status).toBe('AVAILABLE');
    await admin.post(`/api/seats/${randomUUID()}/admin-sale`).expect(404);

    // La compra de un pasajero no se puede desbloquear.
    await agent.post(`/api/seats/${seat}/hold`).set('x-csrf-token', csrf).expect(200);
    await agent
      .post('/api/bookings')
      .set('x-csrf-token', csrf)
      .set('idempotency-key', randomUUID())
      .send({ passengers: [{ seatId: seat, passengerName: 'Ana' }], paymentToken: 'tok_ok' })
      .expect(201);
    await admin.del(`/api/seats/${seat}/admin-sale`).expect(409);
    expect((await mine()).status).toBe('BOOKED');
    await t.db.booking.deleteMany({ where: { seatId: seat } });
    await t.db.seat.update({ where: { id: seat }, data: { status: 'AVAILABLE', heldBy: null } });
  });

  it('auditoría: filtros, fechas y cursor', async () => {
    const audit = t.app.get<AuditUseCases>(AUDIT_USE_CASES);
    for (let i = 0; i < 2; i++) {
      const r = await audit.record.execute({
        id: randomUUID(),
        type: 'cobertura.probada',
        aggregateType: 'cobertura',
        aggregateId: entityId,
        occurredAt: new Date(),
        actorId: null,
        before: i ? { n: 0 } : null,
        after: i ? null : { n: 1 },
        requestId: null,
      });
      expect(r.ok).toBe(true);
    }
    const filter = { entityId, from: new Date(Date.now() - 60_000), to: new Date() };
    const page = await audit.search.execute({ filter, limit: 1 });
    expect(page.items).toHaveLength(1);
    const rest = await audit.search.execute({ filter, after: page.nextCursor! });
    expect(rest.items).toHaveLength(1);
    expect(rest.nextCursor).toBeNull();
    expect(
      (await audit.search.execute({ filter: { entityId, from: new Date(0) } })).items,
    ).toHaveLength(2);
    expect((await audit.search.execute({ filter: { entityId, to: new Date(0) } })).items).toEqual(
      [],
    );

    const admin = await login('admin@local.test');
    const res = await admin.agent.get(`/api/audit/events?entityId=${entityId}&limit=5`).expect(200);
    expect(res.body.items).toHaveLength(2);
  });

  it('vuelos: sin tarifa, inexistente y cambio de estado', async () => {
    const flights = t.app.get<FlightRepository>(FLIGHT_REPOSITORY);
    const bare = randomUUID();
    const departsAt = new Date('2031-05-05T10:00:00Z');
    await t.db.flight.create({
      data: {
        id: bare,
        code: 'NOFARE',
        origin: 'ZZX',
        destination: 'ZZY',
        departsAt,
        arrivesAt: departsAt,
      },
    });
    try {
      const found = await t.app
        .get(SearchFlights)
        .execute({ origin: 'ZZX', destination: 'ZZY', date: '2031-05-05' });
      expect(found[0]).toMatchObject({ price: 0, currency: 'COP' });
      expect(await flights.lockForShare(bare)).toMatchObject({ price: 0, currency: 'COP' });
      expect(await flights.lockForShare(randomUUID())).toBeNull();
      expect(await flights.lockForUpdate(randomUUID())).toBeNull();

      const change = t.app.get(ChangeFlightStatus);
      const actorId = randomUUID();
      const missing = await change.execute({
        flightId: randomUUID(),
        status: 'DELAYED',
        actorId,
      });
      expect(missing.ok).toBe(false);
      const same = await change.execute({ flightId: bare, status: 'SCHEDULED', actorId });
      expect(same.ok).toBe(true);
    } finally {
      await t.db.flight.delete({ where: { id: bare } });
    }
  });

  it('reservas: mapa, ocupación, soltar y rechazos', async () => {
    // admin como pasajero: otros archivos usan a ana y beto en paralelo.
    const holder = await login('admin@local.test');
    const beto = await login('beto@local.test');
    const [seat, other] = t.seats as [string, string, string];
    const nothing = randomUUID();
    // Los casos anteriores pueden dejar bloqueos en este vuelo.
    await t.db.seat.updateMany({
      where: { flightId: t.flightId },
      data: { status: 'AVAILABLE', heldBy: null, heldUntil: null },
    });

    await holder.post(`/api/seats/${nothing}/hold`).expect(404);
    await holder.del(`/api/seats/${nothing}/hold`).expect(404);
    await holder.post(`/api/seats/${seat}/hold`).expect(200);
    await beto.del(`/api/seats/${seat}/hold`).expect(409);

    const mine = await holder.agent.get(`/api/flights/${t.flightId}/seats`).expect(200);
    expect(mine.body.find((s: { id: string }) => s.id === seat)).toMatchObject({
      status: 'HELD',
      heldByMe: true,
    });
    const theirs = await beto.agent.get(`/api/flights/${t.flightId}/seats`).expect(200);
    expect(theirs.body.find((s: { id: string }) => s.id === seat).heldByMe).toBe(false);
    const counts = await holder.agent.get(`/api/flights/${t.flightId}/occupancy`).expect(200);
    expect(counts.body).toMatchObject({ held: 1, available: 2, booked: 0 });

    const book = (user: typeof holder, seatId: string, paymentToken = 'tok_ok') =>
      user
        .post('/api/bookings')
        .set('idempotency-key', randomUUID())
        .send({ passengers: [{ seatId, passengerName: 'Ana' }], paymentToken });
    await book(holder, nothing).expect(404);
    await book(holder, other).expect(409);
    await book(holder, seat, 'tok_declined').expect(422);
    await holder
      .post('/api/bookings')
      .send({ passengers: [{ seatId: seat, passengerName: 'Ana' }], paymentToken: 'tok_ok' })
      .expect(400);
    await holder.del(`/api/seats/${seat}/hold`).expect(204);

    await holder.post(`/api/seats/${other}/hold`).expect(200);
    await t.db.flight.update({ where: { id: t.flightId }, data: { status: 'CANCELLED' } });
    await book(holder, other).expect(409);
    await holder.post(`/api/seats/${seat}/hold`).expect(409);
  });
});
