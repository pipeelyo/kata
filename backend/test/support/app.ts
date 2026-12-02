// Arranca la API real contra la base de pruebas y crea un vuelo propio, que borra al terminar.
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { PrismaService } from '../../src/platform/database/prisma.service.js';

export async function startApp(seatCount: number) {
  Object.assign(process.env, {
    DATABASE_URL: process.env.TEST_DATABASE_URL,
    DB_POOL_MAX: '10',
    AUTH_MODE: 'local',
    LOCAL_AUTH_PASSWORD: 'clave-de-prueba',
    RATE_LIMIT_PER_MIN: '1000',
  });
  const { AppModule } = await import('../../src/app.module.js');
  const { setupApp } = await import('../../src/setup.js');
  const { PrismaService } = await import('../../src/platform/database/prisma.service.js');
  const app: INestApplication = (
    await Test.createTestingModule({ imports: [AppModule] }).compile()
  ).createNestApplication({ logger: false });
  setupApp(app);
  await app.listen(0);
  const db: PrismaService = app.get(PrismaService);

  const flightId = randomUUID();
  const seats = Array.from({ length: seatCount }, () => randomUUID());
  const departsAt = new Date(Date.now() + 86_400_000);
  await db.flight.create({
    data: {
      id: flightId,
      code: 'TEST',
      origin: 'ZZC',
      destination: 'ZZD',
      departsAt,
      arrivesAt: departsAt,
      fares: { create: { id: randomUUID(), cabin: 'economy', amount: 100, currency: 'COP' } },
    },
  });
  await db.seat.createMany({
    data: seats.map((id, i) => ({ id, flightId, label: `${i + 1}A`, row: i + 1 })),
  });

  const stop = async () => {
    await db.booking.deleteMany({ where: { flightId } });
    await db.seat.deleteMany({ where: { flightId } });
    await db.fare.deleteMany({ where: { flightId } });
    await db.flight.delete({ where: { id: flightId } });
    await app.close();
  };
  return { app, db, flightId, seats, stop };
}
