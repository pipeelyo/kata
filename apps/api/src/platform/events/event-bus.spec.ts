import { describe, expect, it, vi } from 'vitest';
import { newEvent } from '../../shared-kernel/index.js';
import { InMemoryEventBus } from './event-bus.js';

const ev = (type: string) =>
  newEvent({
    type,
    aggregateType: 'X',
    aggregateId: '1',
    occurredAt: new Date(),
    actorId: null,
    before: null,
    after: null,
  });

describe('InMemoryEventBus', () => {
  it('entrega por tipo exacto y a los suscriptores de "*"', async () => {
    const bus = new InMemoryEventBus();
    const exact = vi.fn().mockResolvedValue(undefined);
    const all = vi.fn().mockResolvedValue(undefined);
    const other = vi.fn().mockResolvedValue(undefined);
    bus.subscribe('a.b', exact);
    bus.subscribe('*', all);
    bus.subscribe('c.d', other);
    await bus.publish(ev('a.b'));
    expect(exact).toHaveBeenCalledOnce();
    expect(all).toHaveBeenCalledOnce();
    expect(other).not.toHaveBeenCalled();
  });

  it('si un handler falla, ejecuta los demás y luego lanza (para que el outbox reintente)', async () => {
    const bus = new InMemoryEventBus();
    const good = vi.fn().mockResolvedValue(undefined);
    bus.subscribe('a.b', async () => {
      throw new Error('boom');
    });
    bus.subscribe('a.b', good);
    await expect(bus.publish(ev('a.b'))).rejects.toThrow(AggregateError);
    expect(good).toHaveBeenCalledOnce();
  });

  it('sin suscriptores no falla', async () => {
    await expect(new InMemoryEventBus().publish(ev('nadie'))).resolves.toBeUndefined();
  });
});
