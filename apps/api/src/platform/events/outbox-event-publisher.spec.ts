import { describe, expect, it, vi } from 'vitest';
import { newEvent } from '../../shared-kernel/index.js';
import type { TransactionHost } from '../database/transaction-host.js';
import { InTransactionHandlers } from './in-transaction-handlers.js';
import { OutboxEventPublisher } from './outbox-event-publisher.js';
import { runWithRequestContext } from './request-context.js';

const event = (id = 'p-1') =>
  newEvent({
    type: 'identity.profile.role_changed',
    aggregateType: 'Profile',
    aggregateId: id,
    occurredAt: new Date('2026-01-01T00:00:00Z'),
    actorId: '018f0000-0000-7000-8000-000000000001',
    before: { role: 'USER' },
    after: { role: 'ADMIN' },
  });

const setup = (inTransaction = true) => {
  const createMany = vi.fn().mockResolvedValue({ count: 1 });
  const host = {
    store: { getStore: () => (inTransaction ? {} : undefined) },
    client: { outboxEvent: { createMany } },
  } as unknown as TransactionHost;
  const handlers = new InTransactionHandlers();
  return { publisher: new OutboxEventPublisher(host, handlers), handlers, createMany };
};

describe('OutboxEventPublisher', () => {
  it('guarda cada evento en el outbox con el request_id de la petición', async () => {
    const { publisher, createMany } = setup();
    const e = event();
    await runWithRequestContext({ requestId: 'req-7', actorId: null }, () =>
      publisher.publish([e]),
    );
    expect(createMany).toHaveBeenCalledOnce();
    expect(createMany.mock.calls[0]?.[0].data[0]).toMatchObject({
      id: e.id,
      type: 'identity.profile.role_changed',
      aggregateType: 'Profile',
      aggregateId: 'p-1',
      requestId: 'req-7',
      payload: { before: { role: 'USER' }, after: { role: 'ADMIN' } },
    });
  });

  it('sin contexto de petición, request_id es null', async () => {
    const { publisher, createMany } = setup();
    await publisher.publish([event()]);
    expect(createMany.mock.calls[0]?.[0].data[0].requestId).toBeNull();
  });

  it('ejecuta los handlers en transacción, con el request_id, para cada evento', async () => {
    const { publisher, handlers } = setup();
    const h = vi.fn().mockResolvedValue(undefined);
    handlers.add(h);
    const [a, b] = [event('a'), event('b')];
    await runWithRequestContext({ requestId: 'r', actorId: null }, () => publisher.publish([a, b]));
    expect(h).toHaveBeenCalledTimes(2);
    expect(h).toHaveBeenNthCalledWith(1, a, { requestId: 'r' });
  });

  it('si un handler falla, la publicación falla (y con ella la transacción)', async () => {
    const { publisher, handlers } = setup();
    handlers.add(async () => {
      throw new Error('auditoría caída');
    });
    await expect(publisher.publish([event()])).rejects.toThrow('auditoría caída');
  });

  it('exige un UnitOfWork activo', async () => {
    const { publisher, createMany } = setup(false);
    await expect(publisher.publish([event()])).rejects.toThrow(/UnitOfWork/);
    expect(createMany).not.toHaveBeenCalled();
  });

  it('sin eventos no hace nada ni exige transacción', async () => {
    const { publisher, createMany } = setup(false);
    await expect(publisher.publish([])).resolves.toBeUndefined();
    expect(createMany).not.toHaveBeenCalled();
  });
});
