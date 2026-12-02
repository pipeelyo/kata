import { ConfigService } from '@nestjs/config';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../database/prisma.service.js';
import { InMemoryEventBus } from './event-bus.js';
import { OutboxPoller } from './outbox-poller.js';

const row = (id: string, type = 't.x') => ({
  id,
  aggregate_type: 'A',
  aggregate_id: '1',
  type,
  payload: { before: null, after: { k: 1 } },
  actor_id: null,
  occurred_at: new Date('2026-01-01'),
});

const make = (rows: ReturnType<typeof row>[]) => {
  const updates: string[] = [];
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue(rows),
    // tagged template: el texto SQL viene en strings[0]
    $executeRaw: vi.fn(async (s: TemplateStringsArray, id: string) => {
      updates.push(`${s.join('?').includes('published_at') ? 'published' : 'attempt'}:${id}`);
    }),
  };
  const prisma = {
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const bus = new InMemoryEventBus();
  const config = new ConfigService({
    OUTBOX_POLL_MS: 0,
    OUTBOX_BATCH_SIZE: 20,
    OUTBOX_MAX_ATTEMPTS: 5,
  });
  return { poller: new OutboxPoller(prisma, bus, config as never), bus, updates, tx };
};

describe('OutboxPoller.drainOnce', () => {
  it('entrega los pendientes al bus y los marca como publicados', async () => {
    const { poller, bus, updates } = make([row('1'), row('2')]);
    const seen: string[] = [];
    bus.subscribe('*', async (e) => void seen.push(e.id));
    expect(await poller.drainOnce()).toBe(2);
    expect(seen).toEqual(['1', '2']);
    expect(updates).toEqual(['published:1', 'published:2']);
  });

  it('reconstruye el evento completo desde la fila', async () => {
    const { poller, bus } = make([row('1', 'identity.profile.created')]);
    const handler = vi.fn().mockResolvedValue(undefined);
    bus.subscribe('identity.profile.created', handler);
    await poller.drainOnce();
    expect(handler.mock.calls[0]?.[0]).toMatchObject({
      id: '1',
      type: 'identity.profile.created',
      aggregateType: 'A',
      before: null,
      after: { k: 1 },
    });
  });

  it('un evento que falla suma un intento, no se marca publicado y no frena a los demás', async () => {
    const { poller, bus, updates } = make([row('1', 'mal'), row('2', 'bien')]);
    bus.subscribe('mal', async () => {
      throw new Error('boom');
    });
    expect(await poller.drainOnce()).toBe(1);
    expect(updates).toEqual(['attempt:1', 'published:2']);
  });

  it('sin pendientes devuelve 0', async () => {
    expect(await make([]).poller.drainOnce()).toBe(0);
  });

  it('el timer no arranca con OUTBOX_POLL_MS=0', () => {
    const { poller } = make([]);
    poller.onModuleInit();
    expect((poller as unknown as { timer?: unknown }).timer).toBeUndefined();
  });
});
