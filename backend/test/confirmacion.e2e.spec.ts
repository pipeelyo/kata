// Solo se confirma un bloqueo propio y vigente, y nunca sobre un vuelo que se está cerrando (T-11).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ChangeFlightStatus } from '../src/modules/flights/application/use-cases.js';
import { ConfirmBooking } from '../src/modules/reservations/application/confirm-booking.js';
import { HoldSeat } from '../src/modules/reservations/application/hold-seat.js';
import {
  PAYMENT_GATEWAY,
  type PaymentGateway,
} from '../src/modules/reservations/application/ports.js';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('confirmación de la reserva', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => {
    t = await startApp(4);
  });
  afterAll(() => t.stop());

  const hold = (seatId: string, userId: string) => t.app.get(HoldSeat).execute({ seatId, userId });
  const confirm = (seatId: string, userId: string) =>
    t.app.get(ConfirmBooking).execute({
      userId,
      passengers: [{ seatId, passengerName: 'Prueba' }],
      paymentToken: 'tok_ok',
      idempotencyKey: randomUUID(),
      requestHash: 'h',
    });

  it('rechaza un bloqueo ajeno', async () => {
    const seat = t.seats[0]!;
    await hold(seat, randomUUID());
    expect(await confirm(seat, randomUUID())).toMatchObject({ ok: false });
  });

  it('rechaza un bloqueo propio vencido', async () => {
    const [seat, user] = [t.seats[1]!, randomUUID()];
    await hold(seat, user);
    await t.db.seat.update({ where: { id: seat }, data: { heldUntil: new Date(Date.now() - 1) } });
    expect(await confirm(seat, user)).toMatchObject({ ok: false });
    expect(await t.db.booking.count({ where: { seatId: seat } })).toBe(0);
  });

  it('con bloqueo vigente entrega un código de 8 caracteres y el asiento queda reservado', async () => {
    const [seat, user] = [t.seats[2]!, randomUUID()];
    await hold(seat, user);
    const result = await confirm(seat, user);
    expect(result.ok && result.value.bookings[0]!.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect((await t.db.seat.findUniqueOrThrow({ where: { id: seat } })).status).toBe('BOOKED');
  });

  it('cancelar el vuelo espera a la confirmación en curso y bloquea las nuevas', async () => {
    const [seat, user] = [t.seats[3]!, randomUUID()];
    await hold(seat, user);
    let finishPayment!: () => void;
    const paying = new Promise<void>((resolve) => (finishPayment = resolve));
    const gateway = t.app.get<PaymentGateway>(PAYMENT_GATEWAY, { strict: false });
    const charge = vi.spyOn(gateway, 'charge').mockImplementationOnce(async () => {
      await paying;
      return { reference: 'prueba' };
    });

    const booking = confirm(seat, user);
    await vi.waitFor(() => expect(charge).toHaveBeenCalled());
    let cancelled = false;
    const cancel = t.app
      .get(ChangeFlightStatus)
      .execute({ flightId: t.flightId, status: 'CANCELLED', actorId: randomUUID() })
      .then(() => (cancelled = true));
    await new Promise((r) => setTimeout(r, 500));
    const cancelledWhileConfirming = cancelled;
    finishPayment();
    await Promise.all([booking, cancel]);

    expect(cancelledWhileConfirming).toBe(false);
    expect(await booking).toMatchObject({ ok: true });
    expect(await hold(t.seats[0]!, randomUUID())).toMatchObject({ ok: false });
  }, 20_000);
});
