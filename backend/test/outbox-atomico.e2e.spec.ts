// El evento nace y muere con la transacción del cambio (T-09).
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ConflictError,
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
  err,
  newEvent,
  ok,
  type Result,
  UNIT_OF_WORK,
  type UnitOfWork,
} from '../src/shared-kernel/index.js';
import { startApp } from './support/app.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('outbox atómico', () => {
  let t: Awaited<ReturnType<typeof startApp>>;
  beforeAll(async () => {
    t = await startApp(1);
  });
  afterAll(() => t.stop());

  const publishAndFinish = async (finish: () => Result<null, ConflictError>) => {
    const entityId = randomUUID();
    const uow = t.app.get<UnitOfWork>(UNIT_OF_WORK);
    const events = t.app.get<DomainEventPublisher>(DOMAIN_EVENT_PUBLISHER);
    await uow
      .run(async () => {
        await events.publish([
          newEvent({
            type: 'SeatHeld',
            aggregateType: 'seat',
            aggregateId: entityId,
            actorId: null,
            occurredAt: new Date(),
            before: null,
            after: null,
          }),
        ]);
        return finish();
      })
      .catch(() => undefined);
    return {
      outbox: await t.db.outboxEvent.count({ where: { aggregateId: entityId } }),
      audit: await t.db.auditEvent.count({ where: { entityId } }),
    };
  };

  it('confirmado: queda el evento y su auditoría', async () => {
    expect(await publishAndFinish(() => ok(null))).toEqual({ outbox: 1, audit: 1 });
  });

  it('revertido por error de negocio o excepción: no queda nada', async () => {
    const nothing = { outbox: 0, audit: 0 };
    expect(await publishAndFinish(() => err(new ConflictError('no')))).toEqual(nothing);
    expect(
      await publishAndFinish(() => {
        throw new Error('fallo');
      }),
    ).toEqual(nothing);
  });
});
