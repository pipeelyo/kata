import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DomainEvent } from '../../shared-kernel/index.js';
import type { PrismaService } from '../database/prisma.service.js';
import { InMemoryEventBus } from '../events/event-bus.js';
import { RealtimeHub } from './realtime.hub.js';

const { clients, state, FakeClient } = vi.hoisted(() => {
  const clients: InstanceType<typeof FakeClient>[] = [];
  const state = { failConnect: false };
  class FakeClient {
    handlers: Record<string, (arg: unknown) => void> = {};
    end = vi.fn().mockResolvedValue(undefined);
    query = vi.fn().mockResolvedValue(undefined);
    constructor() {
      clients.push(this);
    }
    on(name: string, fn: (arg: unknown) => void) {
      this.handlers[name] = fn;
    }
    emit(name: string, arg: unknown) {
      this.handlers[name]?.(arg);
    }
    connect() {
      return state.failConnect ? Promise.reject(new Error('sin base')) : Promise.resolve();
    }
  }
  return { clients, state, FakeClient };
});
vi.mock('pg', () => ({ default: { Client: FakeClient } }));

const event = { type: 'SeatHeld', after: { flightId: 'f', seatId: 's' } } as unknown as DomainEvent;
const make = (url?: string) => {
  const bus = new InMemoryEventBus();
  const prisma = { $executeRaw: vi.fn().mockResolvedValue(1) };
  const config = new ConfigService(url ? { LISTEN_DATABASE_URL: url } : {});
  const hub = new RealtimeHub(bus, prisma as unknown as PrismaService, config as never);
  const seen: unknown[] = [];
  hub.events$.subscribe((e) => seen.push(e));
  return { hub, bus, prisma, seen };
};

afterEach(() => {
  clients.length = 0;
  state.failConnect = false;
  vi.useRealTimers();
});

describe('RealtimeHub', () => {
  it('sin conexión de escucha reparte en la propia instancia', async () => {
    const { hub, bus, seen } = make();
    await hub.onModuleInit();
    await bus.publish(event);
    expect(seen).toEqual([{ type: 'SeatHeld', flightId: 'f', seatId: 's' }]);
    await hub.beforeApplicationShutdown();
    expect(clients).toHaveLength(0);
  });

  it('con escucha publica por pg_notify y reparte lo que llega de la base', async () => {
    const { hub, bus, prisma, seen } = make('postgresql://x');
    await hub.onModuleInit();
    await bus.publish(event);
    expect(prisma.$executeRaw).toHaveBeenCalledOnce();
    expect(seen).toEqual([]);
    clients[0]!.emit('notification', { payload: '{"type":"SeatBooked"}' });
    expect(seen).toEqual([{ type: 'SeatBooked' }]);
    await hub.beforeApplicationShutdown();
    expect(clients[0]!.end).toHaveBeenCalled();
  });

  it('si no puede conectar reintenta a los 2 s, y deja de hacerlo al apagar', async () => {
    vi.useFakeTimers();
    state.failConnect = true;
    const { hub } = make('postgresql://x');
    await hub.onModuleInit();
    await vi.advanceTimersByTimeAsync(2000);
    expect(clients).toHaveLength(2);
    await hub.beforeApplicationShutdown();
    clients[1]!.emit('error', new Error('cayó'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(clients).toHaveLength(2);
  });
});
