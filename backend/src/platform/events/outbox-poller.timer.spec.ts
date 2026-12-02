import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../database/prisma.service.js';
import { InMemoryEventBus } from './event-bus.js';
import { OutboxPoller } from './outbox-poller.js';

const make = (pollMs: number, transaction: () => Promise<number>) => {
  const prisma = { $transaction: vi.fn(transaction) };
  const config = new ConfigService({
    OUTBOX_POLL_MS: pollMs,
    OUTBOX_BATCH_SIZE: 1,
    OUTBOX_MAX_ATTEMPTS: 1,
  });
  const poller = new OutboxPoller(
    prisma as unknown as PrismaService,
    new InMemoryEventBus(),
    config as never,
  );
  return { poller, prisma };
};

describe('OutboxPoller: temporizador', () => {
  afterEach(() => vi.useRealTimers());

  it('lee cada intervalo, sobrevive a un fallo y para al cerrar', async () => {
    vi.useFakeTimers();
    const { poller, prisma } = make(100, () => Promise.reject(new Error('sin base')));
    poller.onModuleInit();
    await vi.advanceTimersByTimeAsync(250);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    await poller.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(500);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('con 0 no arranca', async () => {
    vi.useFakeTimers();
    const { poller, prisma } = make(0, () => Promise.resolve(0));
    poller.onModuleInit();
    await vi.advanceTimersByTimeAsync(1000);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
